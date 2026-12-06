// Model routing + cost tracking.
// "quick" side-thread explanations go to the cheapest model;
// "deep" explanations (code, follow-ups, "explain more") go to a stronger one.

export const MODELS = {
  quick: "claude-haiku-5-5",
  deep: "claude-sonnet-5-5",
  capture: "claude-haiku-5-5", // reading code from a photo
};

// USD per 1M tokens (Anthropic first-party prices).
export const PRICES = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 }, // used only as the "what if we used one big model" baseline
};

const BASELINE_MODEL = "claude-opus-5-5";

export function costOf(model, usage) {
  const p = PRICES[model];
  if (!p || !usage) return 0;
  return (usage.input_tokens * p.input + usage.output_tokens * p.output) / 1_000_000;
}

// Running totals so we can prove the savings with real numbers.
export const stats = {
  requests: 0,
  cacheHits: 0,
  byModel: {},
  costUsd: 0,
  baselineUsd: 0, // same tokens priced at the big model
};

export function record(model, usage) {
  stats.requests += 1;
  stats.byModel[model] = (stats.byModel[model] || 0) + 1;
  stats.costUsd += costOf(model, usage);
  stats.baselineUsd += costOf(BASELINE_MODEL, usage);
}

export function recordCacheHit(usage) {
  stats.requests += 1;
  stats.cacheHits += 1;
  // A cache hit costs us nothing, but would have cost the baseline a full call.
  stats.baselineUsd += costOf(BASELINE_MODEL, usage);
}
