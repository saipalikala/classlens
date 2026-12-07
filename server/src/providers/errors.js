// One error type for every AI provider, so routes never need to know which one is active.
export class AiError extends Error {
  constructor(message, status, cause) {
    super(message, { cause });
    this.name = "AiError";
    this.status = status; // HTTP status we send to the browser
  }
}

export const badKey = (keyName, cause) =>
  new AiError(`The server's AI key was rejected. Check ${keyName} in server/.env.`, 500, cause);

export const rateLimited = (cause) =>
  new AiError("The AI limit was reached. Wait a minute and try again.", 429, cause);

export const unavailable = (cause) =>
  new AiError("The AI service had a problem. Please try again.", 502, cause);
