import Anthropic from "@anthropic-ai/sdk";
import { MODELS, costOf, record, recordCacheHit } from "./pricing.js";
import { mockCapture, mockExplain } from "./mock.js";

export const USE_MOCK = process.env.MOCK_AI === "true" || !process.env.ANTHROPIC_API_KEY;

const client = USE_MOCK ? null : new Anthropic();

const EXPLAIN_SYSTEM = `You are ClassLens, a friendly tutor. A student is following code their teacher shows in class.
They highlighted something they don't understand. Explain ONLY the highlighted part.

Rules:
- Use the surrounding lines only as context, to explain what the highlight does in THIS program.
- QUICK mode: 2-3 short sentences in plain words. No headings, no lists.
- DEEP mode: up to about 150 words. You may add one tiny example. Use simple language.
- For follow-up questions, answer the question directly and briefly.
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

function textOf(response) {
  return response.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}

async function callModel(model, params) {
  if (model === MODELS.deep) {
    // Sonnet 5.5: if a safety classifier declines, let the API retry on a fallback model.
    return client.beta.messages.create({
      model,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      ...params,
    });
  }
  return client.messages.create({ model, ...params });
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
  // Routing: quick + short -> Haiku. Deep, follow-ups, or big code blocks -> Sonnet.
  const tier = mode === "deep" || question || isCodeBlock ? "deep" : "quick";
  const model = MODELS[tier];

  const cacheKey = !question && history.length === 0 ? JSON.stringify([tier, selection, context]) : null;
  if (cacheKey && cache.has(cacheKey)) {
    const hit = cache.get(cacheKey);
    recordCacheHit(hit.usage);
    return { ...hit, cached: true, costUsd: 0 };
  }

  if (USE_MOCK) {
    const result = await mockExplain({ selection, tier, question });
    record(model, result.usage);
    const out = { ...result, model, tier, cached: false, costUsd: costOf(model, result.usage), mock: true };
    if (cacheKey) remember(cacheKey, out);
    return out;
  }

  const firstTurn = `${tier.toUpperCase()} mode.
Highlighted: """${selection}"""
Surrounding lines: """${context}"""`;

  const messages = [{ role: "user", content: firstTurn }, ...history];
  if (question) messages.push({ role: "user", content: question });

  const response = await callModel(model, {
    max_tokens: tier === "quick" ? 400 : 1200,
    system: EXPLAIN_SYSTEM,
    output_config: { effort: tier === "quick" ? "low" : "medium" },
    messages,
  });

  if (response.stop_reason === "refusal") {
    return { answer: "Sorry, I can't explain this one. Try highlighting a different part.", model, tier, cached: false, costUsd: 0 };
  }

  const usedModel = response.model || model;
  record(usedModel, response.usage);
  const out = {
    answer: textOf(response),
    model: usedModel,
    tier,
    usage: { input_tokens: response.usage.input_tokens, output_tokens: response.usage.output_tokens },
    cached: false,
    costUsd: costOf(usedModel, response.usage),
  };
  if (cacheKey) remember(cacheKey, out);
  return out;
}

function remember(key, value) {
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  cache.set(key, value);
}

/** Read code from a photo of a screen. */
export async function capture({ base64, mediaType }) {
  const model = MODELS.capture;

  if (USE_MOCK) {
    const result = await mockCapture();
    record(model, result.usage);
    return { ...result, model, costUsd: costOf(model, result.usage), mock: true };
  }

  const response = await client.messages.create({
    model,
    max_tokens: 4000,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
          { type: "text", text: CAPTURE_PROMPT },
        ],
      },
    ],
  });

  if (response.stop_reason === "refusal") {
    throw Object.assign(new Error("The image couldn't be processed."), { status: 422 });
  }

  record(model, response.usage);
  const raw = textOf(response);
  if (raw === "NO_CODE") {
    throw Object.assign(new Error("No code found in that photo. Try a clearer, closer shot."), { status: 422 });
  }

  const match = raw.match(/^LANGUAGE:\s*(.+)\n([\s\S]*)$/);
  const language = match ? match[1].trim().toLowerCase() : "text";
  const code = (match ? match[2] : raw).replace(/^```\w*\n?|```$/g, "").trimEnd();

  return {
    code,
    language,
    model,
    costUsd: costOf(model, response.usage),
    truncated: response.stop_reason === "max_tokens",
  };
}
