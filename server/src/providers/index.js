import { gemini } from "./gemini.js";
import { claude } from "./claude.js";

const PROVIDERS = { gemini, claude };

export const PROVIDER_NAME = (process.env.AI_PROVIDER || "gemini").toLowerCase();
export const provider = PROVIDERS[PROVIDER_NAME];
if (!provider) {
  throw new Error(`Unknown AI_PROVIDER "${PROVIDER_NAME}". Use one of: ${Object.keys(PROVIDERS).join(", ")}`);
}

// Which model does which job. Any of them can be swapped in .env without touching code.
export const MODELS = {
  quick: process.env.AI_MODEL_QUICK || provider.models.quick,
  deep: process.env.AI_MODEL_DEEP || provider.models.deep,
  capture: process.env.AI_MODEL_CAPTURE || provider.models.capture,
};

// No key -> demo mode with mock answers.
export const USE_MOCK = process.env.MOCK_AI === "true" || !process.env[provider.keyName];
