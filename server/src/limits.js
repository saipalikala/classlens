// Protects the AI quota and the server from overuse.
//
// 1. Rate limits: how often one person may do something.
//    A whole class usually shares one Wi-Fi address, so inside a class we count per student, not per address.
// 2. AI budget: how many AI requests are allowed per day, whatever happens. Answers from the cache are free.
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { db } from "./db.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const tooMany = (message) => Object.assign(new Error(message), { status: 429 });

const limiter = ({ message, ...options }) =>
  rateLimit({
    keyGenerator: (req) => ipKeyGenerator(req.ip),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) => next(tooMany(message)),
    ...options,
  });

// ---------- Rate limits ----------

const perStudent = limiter({
  windowMs: MINUTE,
  limit: 15,
  keyGenerator: (req) => `${String(req.body.classCode).toUpperCase()}:${req.body.studentId ?? "teacher"}`,
  message: "That's a lot of questions at once. Take a minute, then ask again.",
});

// Scanning code works without a class, so strangers can use it too. High enough for a whole class scanning
// the board from one Wi-Fi address; the daily public budget below is the real protection.
export const perVisitor = limiter({
  windowMs: 10 * MINUTE,
  limit: 300,
  message: "Too many requests from your network. Please try again in a few minutes.",
});

export const askLimit = (req, res, next) => (req.body?.materialId ? perStudent : perVisitor)(req, res, next);

export const newClassLimit = limiter({
  windowMs: HOUR,
  limit: 10,
  message: "Too many new classes from your network. Please try again in an hour.",
});

export const joinLimit = limiter({
  windowMs: HOUR,
  limit: 300, // several full classes on the same Wi-Fi
  message: "Too many people joined from your network. Please try again later.",
});

export const uploadLimit = limiter({
  windowMs: HOUR,
  limit: 40,
  keyGenerator: (req) => req.class.code,
  message: "Too many uploads for this class. Please try again in an hour.",
});

export const signInLimit = limiter({
  windowMs: 10 * MINUTE,
  limit: 100, // a whole class signing in on the same Wi-Fi
  message: "Too many sign-ins from your network. Please try again in a few minutes.",
});

// Counts only wrong codes and keys, so it stops guessing but not normal use.
export const guessLimit = limiter({
  windowMs: 10 * MINUTE,
  limit: 300,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 403 && res.statusCode !== 404,
  message: "Too many failed attempts from your network. Please try again in a few minutes.",
});

// ---------- Daily AI budget ----------

const number = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

const DAILY = {
  total: number("AI_DAILY_LIMIT", 1500),
  public: number("AI_DAILY_LIMIT_PUBLIC", 200), // everyone without a class, together
  class: number("AI_DAILY_LIMIT_CLASS", 500), // each class
};

db.exec("CREATE TABLE IF NOT EXISTS ai_usage (day TEXT, pool TEXT, count INTEGER NOT NULL, PRIMARY KEY (day, pool))");
const read = db.prepare("SELECT count FROM ai_usage WHERE day = ? AND pool = ?");
const add = db.prepare("INSERT INTO ai_usage VALUES (?, ?, 1) ON CONFLICT (day, pool) DO UPDATE SET count = count + 1");

// Google resets its free limits at midnight Pacific time, so our day starts then too.
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });

/**
 * Call this right before every AI request.
 * @param {string} [classCode]  leave out for use outside a class
 */
export function spendAiBudget(classCode) {
  const day = today();
  const pool = classCode ? `class:${classCode}` : "public";
  const used = (name) => read.get(day, name)?.count ?? 0;

  if (used("total") >= DAILY.total) throw tooMany("ClassLens has used all its AI answers for today. Please try again tomorrow.");
  if (used(pool) >= (classCode ? DAILY.class : DAILY.public)) {
    throw tooMany(
      classCode
        ? "Your class has used all its AI answers for today. Please try again tomorrow."
        : "Free scanning has reached its limit for today. Please try again tomorrow.",
    );
  }
  add.run(day, "total");
  add.run(day, pool);
}
