import { provider, MODELS, USE_MOCK } from "./providers/index.js";
import { AiError } from "./providers/errors.js";
import { costOf, labelOf, record, recordCacheHit } from "./pricing.js";
import { mockCapture, mockExplain } from "./mock.js";

const EXPLAIN_SYSTEM = `You are ClassLens, a friendly tutor. A student is following code their teacher shows in class.
They highlighted something they don't understand. Explain ONLY the highlighted part.

Rules:
- Use the surrounding lines only as context, to explain what the highlight does in THIS program.
- QUICK mode: 2-3 short sentences in plain words. No headings, no lists.
- DEEP mode: up to about 150 words. You may add one tiny example. Use simple language.
- For follow-up questions, answer the question directly and briefly.
- Write plain text, not Markdown.
- Never rewrite the whole program.`;

const CAPTURE_PROMPT = `This is a photo of a classroom screen or projector showing code.
Transcribe the code exactly as written, keeping indentation.
Only fix obvious recognition errors caused by glare or blur (for example a missing closing bracket).
Reply in this exact format and nothing else:
LANGUAGE: <language name>
<the code>

Do not use markdown code fences. If there is no code in the image, reply with exactly: NO_CODE`;

// Small in-memory cache: many students highlight the same thing (e.g. "def", "range").
// Only first-turn questions are cached; follow-ups depend on the thread.
const cache = new Map();
const CACHE_LIMIT = 500;

function remember(key, value) {
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  cache.set(key, value);
}

/**
 * Explain a highlighted selection.
 * @param {object} args
 * @param {string} args.selection  the highlighted text
 * @param {string} args.context    a few lines around it (NOT the whole program -> fewer tokens)
 * @param {"quick"|"deep"} args.mode
 * @param {{role:"user"|"assistant", content:string}[]} args.history  earlier turns in this side thread
 * @param {string} [args.question] follow-up question
 */
export async function explain({ selection, context, mode, history = [], question }) {
  const isCodeBlock = selection.includes("\n") && selection.length > 80;
  // Routing: short and quick -> cheap model. Deep, follow-ups, or big code blocks -> stronger model.
  const tier = mode === "deep" || question || isCodeBlock ? "deep" : "quick";

  const cacheKey = !question && history.length === 0 ? JSON.stringify([tier, selection, context]) : null;
  if (cacheKey && cache.has(cacheKey)) {
    const hit = cache.get(cacheKey);
    recordCacheHit(hit.usage);
    return { ...hit, cached: true, costUsd: 0 };
  }

  let result;
  if (USE_MOCK) {
    result = { ...(await mockExplain({ selection, tier, question })), model: MODELS[tier] };
  } else {
    const firstTurn = `${tier.toUpperCase()} mode.
Highlighted: """${selection}"""
Surrounding lines: """${context}"""`;
    const messages = [{ role: "user", content: firstTurn }, ...history];
    if (question) messages.push({ role: "user", content: question });

    result = await provider.generate({
      model: MODELS[tier],
      system: EXPLAIN_SYSTEM,
      messages,
      // Generous caps because they include hidden thinking; the prompt controls the answer's length.
      maxTokens: tier === "quick" ? 2000 : 6000,
      effort: tier === "quick" ? "low" : "medium",
    });
  }

  record(result.model, result.usage);
  if (!result.text) throw new AiError("No answer came back for that one. Try highlighting a different part.", 502);

  const out = {
    answer: result.text,
    model: result.model,
    modelLabel: labelOf(result.model),
    tier,
    usage: result.usage,
    cached: false,
    costUsd: costOf(result.model, result.usage),
  };
  if (cacheKey && !result.truncated) remember(cacheKey, out);
  return out;
}

/** Read code from a photo of a screen. */
export async function capture({ base64, mediaType }) {
  const result = USE_MOCK
    ? { ...(await mockCapture()), model: MODELS.capture }
    : await provider.generate({
        model: MODELS.capture,
        messages: [{ role: "user", content: CAPTURE_PROMPT }],
        image: { base64, mediaType },
        maxTokens: 16000,
        effort: "low",
      });

  record(result.model, result.usage);
  if (!result.text) throw new AiError("The photo couldn't be read. Please try again.", 502);
  if (result.text === "NO_CODE") {
    throw new AiError("No code found in that photo. Try a clearer, closer shot.", 422);
  }

  // Models sometimes add code fences even when told not to.
  const raw = result.text.replace(/^```\w*\r?\n/, "").replace(/\r?\n```$/, "");
  const match = raw.match(/^LANGUAGE:[ \t]*(.+)\r?\n([\s\S]*)$/);
  const code = (match ? match[2] : raw).replace(/^```\w*\r?\n/, "").replace(/\r?\n```$/, "").trimEnd();

  return {
    code,
    language: match ? match[1].trim().toLowerCase() : "text",
    model: result.model,
    costUsd: costOf(result.model, result.usage),
    truncated: Boolean(result.truncated),
  };
}
