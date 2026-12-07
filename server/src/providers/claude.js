import Anthropic from "@anthropic-ai/sdk";
import { badKey, rateLimited, unavailable } from "./errors.js";

let client;

function toMessages(messages, attachment) {
  return messages.map((m, i) => {
    if (!attachment || i !== 0) return { role: m.role, content: m.content };
    return {
      role: m.role,
      content: [
        {
          type: attachment.mediaType === "application/pdf" ? "document" : "image",
          source: { type: "base64", media_type: attachment.mediaType, data: attachment.base64 },
        },
        { type: "text", text: m.content },
      ],
    };
  });
}

function translateError(err) {
  if (err instanceof Anthropic.AuthenticationError) return badKey("ANTHROPIC_API_KEY", err);
  if (err instanceof Anthropic.RateLimitError) return rateLimited(err);
  return unavailable(err);
}

export const claude = {
  keyName: "ANTHROPIC_API_KEY",
  models: { quick: "claude-haiku-5-5", deep: "claude-sonnet-5-5", capture: "claude-haiku-5-5" },
  baseline: "claude-opus-5-5",

  async generate({ model, system, messages, attachment, schema, maxTokens, effort, retries, timeout = 45_000 }) {
    client ??= new Anthropic();
    const params = {
      model,
      max_tokens: maxTokens,
      output_config: { effort, ...(schema && { format: { type: "json_schema", schema } }) },
      messages: toMessages(messages, attachment),
      ...(system && { system }),
    };
    const options = { maxRetries: retries, timeout };
    let response;
    try {
      // Sonnet 5.5: if a safety classifier declines, let the API retry on a fallback model.
      response =
        model === "claude-sonnet-5-5"
          ? await client.beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }, options)
          : await client.messages.create(params, options);
    } catch (err) {
      throw translateError(err);
    }
    const refused = response.stop_reason === "refusal";
    return {
      text: refused ? "" : response.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim(),
      model: response.model,
      truncated: response.stop_reason === "max_tokens",
      usage: { input_tokens: response.usage.input_tokens, output_tokens: response.usage.output_tokens },
    };
  },
};
