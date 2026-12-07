import { GoogleGenAI } from "@google/genai";
import { badKey, rateLimited, unavailable } from "./errors.js";

let client;

// Our history format ({ role, content }) -> Gemini "steps".
function toSteps(messages, attachment) {
  return messages.map((m, i) => {
    const content = [{ type: "text", text: m.content }];
    if (attachment && i === 0) {
      const type = attachment.mediaType === "application/pdf" ? "document" : "image";
      content.unshift({ type, data: attachment.base64, mime_type: attachment.mediaType });
    }
    return { type: m.role === "assistant" ? "model_output" : "user_input", content };
  });
}

function translateError(err) {
  // Google reports an invalid key as a 400, so the status alone is not enough.
  const invalidKey = /API_KEY_INVALID|API key not valid/i.test(`${err.body ?? ""} ${err.message ?? ""}`);
  if (invalidKey || err.status === 401 || err.status === 403) return badKey("GEMINI_API_KEY", err);
  if (err.status === 429) return rateLimited(err);
  return unavailable(err);
}

export const gemini = {
  keyName: "GEMINI_API_KEY",
  // All three have a free tier. Change them in .env (AI_MODEL_*), not here.
  models: { quick: "gemini-3.5-flash-lite", deep: "gemini-4-hydrogen", capture: "gemini-3.5-flash-lite" },
  baseline: "gemini-4-carbon",

  async generate({ model, system, messages, attachment, schema, maxTokens, effort, retries, timeout = 45_000 }) {
    client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    let result;
    try {
      result = await client.interactions.create(
        {
          model,
          system_instruction: system,
          input: toSteps(messages, attachment),
          // max_output_tokens includes the model's hidden thinking, so it must not be too small.
          generation_config: { max_output_tokens: maxTokens, thinking_level: effort },
          ...(schema && { response_format: { type: "text", mime_type: "application/json", schema } }),
          store: false, // we keep the history ourselves
        },
        // The SDK retries for over 30 seconds by default, far too long for a student to wait.
        { maxRetries: retries, timeout },
      );
    } catch (err) {
      throw translateError(err);
    }
    const usage = result.usage ?? {};
    return {
      text: (result.output_text ?? "").trim(),
      model,
      truncated: result.status === "incomplete",
      usage: {
        input_tokens: usage.total_input_tokens ?? 0,
        // Thinking tokens are billed as output.
        output_tokens: (usage.total_output_tokens ?? 0) + (usage.total_thought_tokens ?? 0),
      },
    };
  },
};
