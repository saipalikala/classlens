// Signing in with Google, and what belongs to an account. The routes are listed in docs/accounts-api.md.
//
// How it works:
// 1. Google's button in the browser gives us an ID token: a message signed by Google saying who the person is.
// 2. We check Google's signature, and that the token was made for our Client ID (not for another website).
// 3. We create a session: a long random id in an HttpOnly cookie, which JavaScript in the page can't read.
//    The database only keeps a hash of it.
import { createHash, randomBytes } from "node:crypto";
import express from "express";
import { OAuth2Client } from "google-auth-library";
import { db } from "./db.js";
import { signInLimit } from "./limits.js";
import { keyMatches } from "./classes.js";

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const google = new OAuth2Client();

const COOKIE = "classlens_session";
const SESSION_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

const fail = (status, message) => Object.assign(new Error(message), { status });
const hash = (token) => createHash("sha256").update(token).digest("hex");
const now = () => new Date().toISOString();

// ---------- Who is this? (runs before every route) ----------

function readCookie(req, name) {
  for (const part of (req.get("cookie") || "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
}

const findSession = db.prepare(
  `SELECT u.id, u.name, u.email, u.picture FROM sessions s JOIN users u ON u.id = s.user_id
   WHERE s.id = ? AND s.expires_at > ?`,
);

/** Sets req.user when the request carries a valid session cookie. Never trusts a user id from the browser. */
export async function session(req, _res, next) {
  const token = readCookie(req, COOKIE);
  req.user = token ? await findSession.get(hash(token), now()) : undefined;
  next();
}

const signedIn = (req, _res, next) => next(req.user ? undefined : fail(401, "Sign in first."));

function cookieOptions(req) {
  // Secure: only sent over HTTPS. On localhost there is no HTTPS, so only when the request came in over it.
  return { httpOnly: true, sameSite: "lax", secure: req.secure, path: "/" };
}

// ---------- /api/auth ----------

export const auth = express.Router();

auth.get("/me", (req, res) => res.json({ user: req.user ?? null }));

auth.post("/google", signInLimit, async (req, res) => {
  if (!CLIENT_ID) throw fail(503, "Sign-in isn't set up on this server yet (GOOGLE_CLIENT_ID is missing).");
  const credential = req.body?.credential;
  if (typeof credential !== "string" || credential.length > 4096) throw fail(400, "Sign in with the Google button.");

  let person;
  try {
    const ticket = await google.verifyIdToken({ idToken: credential, audience: CLIENT_ID });
    person = ticket.getPayload();
  } catch (err) {
    console.warn(`Google sign-in rejected: ${err.message}`);
    throw fail(401, "Google sign-in didn't work. Please try again.");
  }
  if (!person?.sub || !person.email || person.email_verified === false) {
    throw fail(401, "Your Google account needs a verified email address.");
  }

  const name = (person.name || person.email.split("@")[0]).slice(0, 80);
  await db
    .prepare(
      `INSERT INTO users (google_id, email, name, picture) VALUES (?, ?, ?, ?)
       ON CONFLICT (google_id) DO UPDATE SET email = excluded.email, name = excluded.name, picture = excluded.picture`,
    )
    .run(person.sub, person.email.slice(0, 200), name, person.picture?.slice(0, 500) ?? null);
  const user = await db.prepare("SELECT id, name, email, picture FROM users WHERE google_id = ?").get(person.sub);

  await db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now()); // tidy up old sessions
  const token = randomBytes(32).toString("base64url");
  await db
    .prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)")
    .run(hash(token), user.id, new Date(Date.now() + SESSION_DAYS * DAY).toISOString());
  res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: SESSION_DAYS * DAY });
  res.json({ user });
});

auth.post("/logout", async (req, res) => {
  const token = readCookie(req, COOKIE);
  if (token) await db.prepare("DELETE FROM sessions WHERE id = ?").run(hash(token));
  res.clearCookie(COOKIE, cookieOptions(req));
  res.status(204).end();
});

// ---------- /api/me: what belongs to the signed-in person ----------

export const me = express.Router();
me.use(signedIn);

me.get("/classes", async (req, res) => {
  const teaching = await db
    .prepare("SELECT code, name FROM classes WHERE owner_id = ? ORDER BY created_at")
    .all(req.user.id);
  const joined = await db
    .prepare(
      `SELECT c.code, c.name, s.name AS student FROM students s JOIN classes c ON c.code = s.class_code
       WHERE s.user_id = ? ORDER BY s.joined_at DESC, s.id DESC`,
    )
    .all(req.user.id);
  res.json({ teaching, joined });
});

/**
 * Moves what this browser made before signing in into the account:
 * classes it teaches (proven by the teacher key) and classes it joined (by the browser's random studentId).
 * Runs each update one by one: `claim` is rare, and a crash in the middle just leaves this signed-in person
 * to re-claim later.
 */
me.post("/claim", async (req, res) => {
  const list = (value) => (Array.isArray(value) ? value.slice(0, 50) : []);
  const userId = req.user.id;
  let classes = 0;
  let students = 0;

  for (const { code, key } of list(req.body?.classes)) {
    const found = await db.prepare("SELECT * FROM classes WHERE code = ?").get(String(code).toUpperCase());
    if (!found || !keyMatches(found, key)) continue;
    if (found.owner_id !== null && found.owner_id !== userId) continue; // already someone else's
    await db.prepare("UPDATE classes SET owner_id = ? WHERE code = ?").run(userId, found.code);
    classes++;
  }

  for (const { code, studentId } of list(req.body?.students)) {
    const classCode = String(code).toUpperCase();
    const record = await db
      .prepare("SELECT * FROM students WHERE class_code = ? AND student_id = ?")
      .get(classCode, String(studentId).slice(0, 64));
    if (!record || (record.user_id !== null && record.user_id !== userId)) continue;
    const mine = await db.prepare("SELECT * FROM students WHERE class_code = ? AND user_id = ?").get(classCode, userId);
    if (mine && mine.id !== record.id) {
      // Joined on two devices before signing in: keep one record and move this one's questions to it.
      await db
        .prepare(
          `UPDATE questions SET student_id = ? WHERE student_id = ?
           AND material_id IN (SELECT id FROM materials WHERE class_code = ?)`,
        )
        .run(mine.student_id, record.student_id, classCode);
      await db.prepare("UPDATE students SET joined_at = min(joined_at, ?) WHERE id = ?").run(record.joined_at, mine.id);
      await db.prepare("DELETE FROM students WHERE id = ?").run(record.id);
    } else {
      await db.prepare("UPDATE students SET user_id = ? WHERE id = ?").run(userId, record.id);
    }
    students++;
  }
  res.json({ classes, students });
});
