import { provider, MODELS, USE_MOCK } from "./providers/index.js";
import { AiError } from "./providers/errors.js";
import { costOf, labelOf, record, recordCacheHit } from "./pricing.js";
import { mockCapture, mockExplain } from "./mock.js";
import { spendAiBudget } from "./limits.js";

const EXPLAIN_SYSTEM = `You are ClassLens, a friendly tutor. A student is following code their teacher shows in class.
They highlighted something they don't understand. Explain ONLY the highlighted part.

Rules:
- Use the surrounding lines only as context, to explain what the highlight does in THIS program.
- QUICK mode: 2-3 short sentences in plain words. No headings, no lists.
- DEEP mode: up to about 150 words. You may add one tiny example. Use simple language.
- For follow-up questions, answer the question directly and briefly.
- Write plain text, not Markdown.
- Never rewrite the whole program.`;

const MATERIAL_SYSTEM = `You are ClassLens, a friendly tutor. A student is reading their teacher's class material.
They highlighted something they don't understand. Explain ONLY the highlighted part.

Rules:
- Explain what it means in THIS material, using the surrounding text as context.
- QUICK mode: 2-3 short sentences in plain words. No headings, no lists.
- DEEP mode: up to about 150 words. You may add one simple everyday example.
- For follow-up questions, answer the question directly and briefly.
- If the material doesn't say, explain from general knowledge and say that it isn't in the notes.
- Write plain text, not Markdown.`;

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

// Questions being answered right now. When 60 students highlight the same word at the same moment,
// the first one asks the AI and the other 59 wait for that answer.
const inProgress = new Map();

function remember(key, value) {
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  cache.set(key, value);
}

export const generateQuick = (request) => provider.generate({ ...request, model: MODELS.quick, retries: 1 });

// Free tiers allow few requests to strong models (Gemini 4 Hydrogen: 20 a day in December 2026).
// When the strong model is used up or busy, the quick model answers instead of showing an error.
let strongModelRestsUntil = 0;

export async function generateStrong(request) {
  if (MODELS.deep !== MODELS.quick && Date.now() >= strongModelRestsUntil) {
    try {
      return await provider.generate({ ...request, model: MODELS.deep, retries: 0 });
    } catch (err) {
      if (err.status !== 429 && err.status !== 502) throw err; // e.g. a wrong key: falling back won't help
      // Don't make every student wait for the same failure.
      strongModelRestsUntil = Date.now() + (err.status === 429 ? 10 * 60_000 : 60_000);
      console.warn(`${MODELS.deep} is unavailable (${err.cause?.status ?? err.status}), using ${MODELS.quick} for now`);
    }
  }
  return generateQuick(request);
}

/**
 * Explain a highlighted selection.
 * @param {object} args
 * @param {string} args.selection  the highlighted text
 * @param {string} args.context    a few lines around it (NOT the whole program -> fewer tokens)
 * @param {"quick"|"deep"} args.mode
 * @param {{role:"user"|"assistant", content:string}[]} args.history  earlier turns in this side thread
 * @param {string} [args.question] follow-up question
 * @param {string} [args.material] title of the class material, when the highlight is from one
 * @param {string} [args.classCode] whose daily AI budget to use
 */
export async function explain({ selection, context, mode, history = [], question, material, classCode }) {
  const isCodeBlock = selection.includes("\n") && selection.length > 80;
  // Routing: short and quick -> cheap model. Deep, follow-ups, or big code blocks -> stronger model.
  const tier = mode === "deep" || question || isCodeBlock ? "deep" : "quick";

  const cacheKey = !question && history.length === 0 ? JSON.stringify([tier, material, selection, context]) : null;
  const ask = () => askAi({ tier, selection, context, history, question, material, classCode });
  if (!cacheKey) return ask(); // follow-ups are personal, so they are never shared

  const shared = cache.get(cacheKey) ?? inProgress.get(cacheKey);
  if (shared) {
    const hit = await shared;
    recordCacheHit(hit.usage);
    return { ...hit, cached: true, costUsd: 0 };
  }

  const job = ask();
  inProgress.set(cacheKey, job);
  try {
    const { truncated, ...answer } = await job;
    if (!truncated) remember(cacheKey, answer);
    return answer;
  } finally {
    inProgress.delete(cacheKey);
  }
}

async function askAi({ tier, selection, context, history, question, material, classCode }) {
  spendAiBudget(classCode);

  let result;
  if (USE_MOCK) {
    result = { ...(await mockExplain({ selection, tier, question })), model: MODELS[tier] };
  } else {
    const firstTurn = `${tier.toUpperCase()} mode.${material ? `\nMaterial: ${material}` : ""}
Highlighted: """${selection}"""
Surrounding text: """${context}"""`;
    const messages = [{ role: "user", content: firstTurn }, ...history];
    if (question) messages.push({ role: "user", content: question });

    const request = {
      system: material ? MATERIAL_SYSTEM : EXPLAIN_SYSTEM,
      messages,
      // Generous caps because they include hidden thinking; the prompt controls the answer's length.
      maxTokens: tier === "quick" ? 2000 : 6000,
      effort: tier === "quick" ? "low" : "medium",
    };
    result = await (tier === "quick" ? generateQuick : generateStrong)(request);
  }

  record(result.model, result.usage);
  if (!result.text) throw new AiError("No answer came back for that one. Try highlighting a different part.", 502);

  return {
    answer: result.text,
    model: result.model,
    modelLabel: labelOf(result.model),
    tier,
    usage: result.usage,
    cached: false,
    costUsd: costOf(result.model, result.usage),
    truncated: Boolean(result.truncated),
  };
}

/** Read code from a photo of a screen. */
export async function capture({ base64, mediaType }) {
  spendAiBudget();
  const result = USE_MOCK
    ? { ...(await mockCapture()), model: MODELS.capture }
    : await provider.generate({
        model: MODELS.capture,
        messages: [{ role: "user", content: CAPTURE_PROMPT }],
        attachment: { base64, mediaType },
        maxTokens: 16000,
        effort: "low",
        retries: 1,
      });

  record(result.model, result.usage);
  if (!result.text) throw new AiError("The photo couldn't be read. Please try again.", 502);
  if (result.text === "NO_CODE") {
    throw new AiError("No code found in that photo. Try a clearer, closer shot.", 422);
  }

  // Models sometimes add code fences even when told not to.
  const raw = result.text.replace(/^```\w*\r?\n/, "").replace(/\r?\n```$/, "");
  const match = raw.match(/^LANGUAGE:[ \t]*(.+)\r?\n([\s\S]*)$/);
  const code = (match ? match[2] : raw)
    .replace(/^```\w*\r?\n/, "")
    .replace(/\r?\n```$/, "")
    .trimEnd();

  return {
    code,
    language: match ? match[1].trim().toLowerCase() : "text",
    model: result.model,
    costUsd: costOf(result.model, result.usage),
    truncated: Boolean(result.truncated),
  };
}
