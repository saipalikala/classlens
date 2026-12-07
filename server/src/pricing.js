import { provider } from "./providers/index.js";

// List prices in USD per 1M tokens (checked December 2026).
// On Gemini's free tier you pay nothing; these show what the same usage would cost on a paid plan.
// gemini-3.8-flash doubles to 1.5 / 7.5 on 1 January 2027.
const PRICES = {
  "gemini-3.5-flash-lite": { label: "Gemini Flash-Lite", input: 0.3, output: 2.5 },
  "gemini-3.8-flash": { label: "Gemini Flash", input: 0.75, output: 3.75 },
  "gemini-4-hydrogen": { label: "Gemini Hydrogen", input: 1.5, output: 7.5 },
  "gemini-4-neon": { label: "Gemini Neon", input: 3, output: 15 },
  "gemini-4-carbon": { label: "Gemini Carbon", input: 4, output: 20 },
  "claude-haiku-5-5": { label: "Claude Haiku", input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { label: "Claude Sonnet", input: 2, output: 10 },
  "claude-opus-5-5": { label: "Claude Opus", input: 4, output: 20 },
};

export const labelOf = (model) => PRICES[model]?.label ?? model;

/** Cost at list price, or null when we don't know the model's price. */
export function costOf(model, usage) {
  const p = PRICES[model];
  if (!p || !usage) return null;
  return (usage.input_tokens * p.input + usage.output_tokens * p.output) / 1_000_000;
}

// Running totals, compared with sending the same tokens to one large model.
export const stats = { requests: 0, cacheHits: 0, byModel: {}, costUsd: 0, baselineUsd: 0 };

export function record(model, usage) {
  stats.requests += 1;
  stats.byModel[model] = (stats.byModel[model] || 0) + 1;
  const cost = costOf(model, usage);
  if (cost === null) return; // unknown price: leave it out of both totals so the % stays honest
  stats.costUsd += cost;
  stats.baselineUsd += costOf(provider.baseline, usage);
}

export function recordCacheHit(usage) {
  stats.requests += 1;
  stats.cacheHits += 1;
  stats.baselineUsd += costOf(provider.baseline, usage) ?? 0;
}
