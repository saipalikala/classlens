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

export function rateLimited(cause) {
  const daily = /per day/i.test(`${cause.body ?? ""} ${cause.message ?? ""}`);
  return new AiError(
    daily ? "Today's AI limit is used up. Please try again tomorrow." : "Too many questions at once. Wait a minute and try again.",
    429,
    cause,
  );
}

export const unavailable = (cause) =>
  new AiError(
    cause.status === 503 || cause.status === 529
      ? "The AI is very busy right now. Please try again in a minute."
      : "The AI service had a problem. Please try again.",
    502,
    cause,
  );
