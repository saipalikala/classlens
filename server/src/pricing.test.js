// Unit tests for the cost accounting that powers /api/stats and the cost-aware routing.
// Run with `npm test` (uses Node's built-in test runner, no extra dependency).
import { test } from "node:test";
import assert from "node:assert/strict";
import { costOf, labelOf, record, recordCacheHit, stats } from "./pricing.js";

const MILLION = { input_tokens: 1_000_000, output_tokens: 1_000_000 };

test("costOf multiplies tokens by the per-million price", () => {
  // Flash-Lite is $0.30 in + $2.50 out per million tokens.
  assert.equal(costOf("gemini-3.5-flash-lite", MILLION), 0.3 + 2.5);
  // Half a million of each is half the cost.
  assert.equal(costOf("gemini-3.5-flash-lite", { input_tokens: 500_000, output_tokens: 500_000 }), (0.3 + 2.5) / 2);
});

test("costOf returns null for an unknown model or missing usage", () => {
  assert.equal(costOf("made-up-model", MILLION), null);
  assert.equal(costOf("gemini-3.5-flash-lite", null), null);
  assert.equal(costOf("gemini-3.5-flash-lite", undefined), null);
});

test("labelOf gives a friendly name, or the id itself when unknown", () => {
  assert.equal(labelOf("gemini-3.5-flash-lite"), "Gemini Flash-Lite");
  assert.equal(labelOf("some-future-model"), "some-future-model");
});

test("record adds to the running totals and the baseline is never cheaper than the model used", () => {
  const before = { ...stats, byModel: { ...stats.byModel } };
  record("gemini-3.5-flash-lite", MILLION);

  assert.equal(stats.requests, before.requests + 1);
  assert.equal(stats.byModel["gemini-3.5-flash-lite"], (before.byModel["gemini-3.5-flash-lite"] || 0) + 1);
  // The actual cost went up by Flash-Lite's price.
  assert.ok(Math.abs(stats.costUsd - before.costUsd - (0.3 + 2.5)) < 1e-9);
  // The baseline (one big model for everything) grew by MORE, so savings stay positive.
  assert.ok(stats.baselineUsd - before.baselineUsd > stats.costUsd - before.costUsd);
});

test("record ignores an unknown model so the savings percentage stays honest", () => {
  const before = { ...stats };
  record("made-up-model", MILLION);

  assert.equal(stats.requests, before.requests + 1); // still counted as a request
  assert.equal(stats.costUsd, before.costUsd); // but not added to either cost total
  assert.equal(stats.baselineUsd, before.baselineUsd);
});

test("recordCacheHit counts a free request against the baseline", () => {
  const before = { ...stats };
  recordCacheHit(MILLION);

  assert.equal(stats.requests, before.requests + 1);
  assert.equal(stats.cacheHits, before.cacheHits + 1);
  assert.equal(stats.costUsd, before.costUsd); // a cache hit costs nothing
  assert.ok(stats.baselineUsd > before.baselineUsd); // but it would have cost something without the cache
});
