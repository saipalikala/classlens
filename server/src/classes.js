import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import path from "node:path";
import express from "express";
import multer from "multer";
import mammoth from "mammoth";
import { db } from "./db.js";
import { makeStudyGuide, planNextClass, sortQuestions } from "./teaching.js";
import { guessLimit, joinLimit, newClassLimit, uploadLimit } from "./limits.js";

export const classes = express.Router();

const MAX_TEXT = 500_000;
const MAX_CLASS_STORAGE = 200 * 1024 * 1024;
const MAX_STUDENTS = 500;

classes.use(guessLimit);
const fail = (status, message) => Object.assign(new Error(message), { status });
const hash = (s) => createHash("sha256").update(s).digest();

// No 0/O or 1/I/L, so a code is easy to copy from the board.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

// ---------- Middleware ----------

classes.param("code", async (req, _res, next, code) => {
  try {
    req.class = await db.prepare("SELECT * FROM classes WHERE code = ?").get(code.toUpperCase());
    next(req.class ? undefined : fail(404, "No class found with that code."));
  } catch (err) {
    next(err);
  }
});

// The teacher proves who they are with the secret key they got when creating the class,
// or, when signed in, by being the account that owns the class.
export const keyMatches = (cls, key) =>
  timingSafeEqual(hash(typeof key === "string" ? key : ""), Buffer.from(cls.teacher_key_hash, "hex"));
const isTeacher = (req, cls = req.class) =>
  (req.user !== undefined && cls.owner_id === req.user.id) || keyMatches(cls, req.get("x-teacher-key"));
const teacherOnly = (req, _res, next) => next(isTeacher(req) ? undefined : fail(403, "Only this class's teacher can do that."));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  defParamCharset: "utf8", // keeps file names in Telugu, Hindi etc. readable
});

// ---------- Everyone with the class code ----------

classes.post("/", newClassLimit, async (req, res) => {
  const name = String(req.body?.name ?? "")
    .trim()
    .slice(0, 80);
  if (!name) throw fail(400, "Give your class a name.");
  const code = newCode();
  const teacherKey = randomBytes(24).toString("base64url");
  await db
    .prepare("INSERT INTO classes (code, name, teacher_key_hash, owner_id) VALUES (?, ?, ?, ?)")
    .run(code, name, hash(teacherKey).toString("hex"), req.user?.id ?? null);
  res.status(201).json({ code, name, teacherKey });
});

classes.get("/:code", async (req, res) => {
  const materials = await db
    .prepare("SELECT id, title, kind, created_at AS createdAt FROM materials WHERE class_code = ? ORDER BY id DESC")
    .all(req.class.code);
  const mine = await ownRecord(req.class.code, req);
  const role = req.user && req.class.owner_id === req.user.id ? "teacher" : mine ? "student" : null;
  res.json({ code: req.class.code, name: req.class.name, materials, role, student: mine?.name ?? null });
});

classes.post("/:code/students", joinLimit, async (req, res) => {
  const studentId = String(req.body?.studentId ?? "").slice(0, 64);
  const name = String(req.body?.name ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  if (!studentId || name.length < 2) throw fail(400, "Enter your name.");
  const mine = await ownRecord(req.class.code, req);
  if (mine) {
    // Signed in and already in this class, maybe from another device: one record per person, just rename it.
    await db.prepare("UPDATE students SET name = ? WHERE id = ?").run(name, mine.id);
    return res.json({ code: req.class.code, className: req.class.name, name });
  }
  const { count } = await db.prepare("SELECT COUNT(*) AS count FROM students WHERE class_code = ?").get(req.class.code);
  if (count >= MAX_STUDENTS) throw fail(409, "This class is full. Tell your teacher.");
  const { changes } = await db
    .prepare(
      `INSERT INTO students (class_code, student_id, name, user_id) VALUES (?, ?, ?, ?)
       ON CONFLICT (class_code, student_id) DO UPDATE SET name = excluded.name, user_id = excluded.user_id
       WHERE students.user_id IS NULL OR students.user_id = excluded.user_id`,
    )
    .run(req.class.code, studentId, name, req.user?.id ?? null);
  if (changes === 0) throw fail(409, "This name belongs to a signed-in account. Sign in to change it.");
  res.json({ code: req.class.code, className: req.class.name, name });
});

export async function findMaterial(classCode, id) {
  const m = await db
    .prepare("SELECT id, title, kind, body, guide FROM materials WHERE id = ? AND class_code = ?")
    .get(Number(id) || 0, String(classCode).toUpperCase());
  if (!m) throw fail(404, "That material was removed or doesn't exist.");
  return m;
}

classes.get("/:code/materials/:id", async (req, res) => {
  const { id, title, kind, body, guide } = await findMaterial(req.class.code, req.params.id);
  res.json({ id, title, kind, text: body, guide: guide && JSON.parse(guide) });
});

classes.get("/:code/materials/:id/file", async (req, res) => {
  const { id, kind } = await findMaterial(req.class.code, req.params.id);
  if (kind !== "pdf") throw fail(404, "This material has no file.");
  const { file } = await db.prepare("SELECT file FROM materials WHERE id = ?").get(id);
  res.set({ "Content-Type": "application/pdf", "X-Content-Type-Options": "nosniff" }).send(Buffer.from(file));
});

const MAX_GUIDE_PDF = 14 * 1024 * 1024; // the AI accepts 20 MB per request, and encoding adds a third
const RETRY_GUIDE_MS = 30_000;
const guideFailedAt = new Map(); // material id -> time, so a failing guide isn't retried by every student at once
const guidesInProgress = new Map(); // material id -> promise, so 40 students opening it cause one AI request

classes.post("/:code/materials/:id/guide", async (req, res) => {
  const material = await findMaterial(req.class.code, req.params.id);
  const { id } = material;
  const again = req.body?.again === true && isTeacher(req); // only the teacher can replace a guide
  if (material.guide && !again) return res.json(JSON.parse(material.guide));

  if (!guidesInProgress.has(id)) {
    const { file } = await db.prepare("SELECT file FROM materials WHERE id = ?").get(id);
    if (file?.length > MAX_GUIDE_PDF) throw fail(400, "This PDF is too big for a study guide. The limit is 14 MB.");
    if (Date.now() - (guideFailedAt.get(id) ?? 0) < RETRY_GUIDE_MS) {
      throw fail(503, "The study guide couldn't be made just now. Please try again in half a minute.");
    }
    const job = makeStudyGuide(req.class.code, { title: material.title, body: material.body, file })
      .then(async (guide) => {
        await db.prepare("UPDATE materials SET guide = ? WHERE id = ?").run(JSON.stringify(guide), id);
        return guide;
      })
      .catch((err) => {
        guideFailedAt.set(id, Date.now());
        throw err;
      })
      .finally(() => guidesInProgress.delete(id));
    guidesInProgress.set(id, job);
  }
  res.json(await guidesInProgress.get(id));
});

// ---------- Margin notes, saved to the signed-in person's account ----------

const MAX_NOTES = 200; // per person per material
const MAX_NOTE_BYTES = 20 * 1024;
const signedIn = (req, _res, next) => next(req.user ? undefined : fail(401, "Sign in to keep your notes on every device."));

classes.get("/:code/materials/:id/notes", signedIn, async (req, res) => {
  const { id } = await findMaterial(req.class.code, req.params.id);
  const rows = await db
    .prepare("SELECT data FROM notes WHERE user_id = ? AND material_id = ? ORDER BY rowid")
    .all(req.user.id, id);
  res.json({ notes: rows.map((r) => JSON.parse(r.data)) });
});

classes.put("/:code/materials/:id/notes/:noteId", signedIn, async (req, res) => {
  const { id } = await findMaterial(req.class.code, req.params.id);
  const { noteId } = req.params;
  const note = req.body;
  if (!/^[\w-]{1,40}$/.test(noteId) || !note || typeof note !== "object" || Array.isArray(note) || String(note.id) !== noteId) {
    throw fail(400, "That note couldn't be saved.");
  }
  const data = JSON.stringify(note);
  if (Buffer.byteLength(data) > MAX_NOTE_BYTES) throw fail(413, "That note is too long to save.");
  const exists = await db
    .prepare("SELECT 1 FROM notes WHERE user_id = ? AND material_id = ? AND note_id = ?")
    .get(req.user.id, id, noteId);
  if (!exists) {
    const { count } = await db
      .prepare("SELECT COUNT(*) AS count FROM notes WHERE user_id = ? AND material_id = ?")
      .get(req.user.id, id);
    if (count >= MAX_NOTES) throw fail(409, `You can keep up to ${MAX_NOTES} notes on one material. Erase some first.`);
  }
  await db
    .prepare(
      `INSERT INTO notes (user_id, material_id, note_id, data) VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id, material_id, note_id) DO UPDATE SET data = excluded.data`,
    )
    .run(req.user.id, id, noteId, data);
  res.status(204).end();
});

classes.delete("/:code/materials/:id/notes/:noteId", signedIn, async (req, res) => {
  const { id } = await findMaterial(req.class.code, req.params.id);
  await db
    .prepare("DELETE FROM notes WHERE user_id = ? AND material_id = ? AND note_id = ?")
    .run(req.user.id, id, req.params.noteId);
  res.status(204).end();
});

// ---------- Teacher only ----------

async function readUpload(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === ".pdf") {
    if (file.buffer.subarray(0, 5).toString() !== "%PDF-") throw fail(400, "That file isn't a valid PDF.");
    return { kind: "pdf", file: file.buffer };
  }
  if (ext === ".docx") {
    const { value } = await mammoth.extractRawText({ buffer: file.buffer }).catch(() => {
      throw fail(400, "That Word file couldn't be opened. Try saving it as a PDF.");
    });
    return { kind: "text", body: value };
  }
  if (ext === ".txt" || ext === ".md") return { kind: "text", body: file.buffer.toString("utf8") };
  throw fail(400, "Upload a PDF, Word (.docx), .txt or .md file. For slides, save them as a PDF first.");
}

classes.post("/:code/materials", teacherOnly, uploadLimit, upload.single("file"), async (req, res) => {
  const content = req.file ? await readUpload(req.file) : { kind: "text", body: String(req.body?.text ?? "") };
  if (content.kind === "text") {
    content.body = content.body
      .replace(/\r\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (!content.body) throw fail(400, "There's no text in that. Try a different file.");
    if (content.body.length > MAX_TEXT) throw fail(400, "Those notes are too long. Split them into smaller parts.");
  }
  const { used } = await db
    .prepare(
      "SELECT COALESCE(SUM(COALESCE(length(file), 0) + COALESCE(length(body), 0)), 0) AS used FROM materials WHERE class_code = ?",
    )
    .get(req.class.code);
  if (used + (content.file?.length ?? content.body.length) > MAX_CLASS_STORAGE) {
    throw fail(413, "This class has used its 200 MB of space. Delete something you no longer need.");
  }
  const fallback = req.file ? path.parse(req.file.originalname).name : "Class notes";
  const title = (String(req.body?.title ?? "").trim() || fallback).slice(0, 120);
  const { lastInsertRowid } = await db
    .prepare("INSERT INTO materials (class_code, title, kind, body, file) VALUES (?, ?, ?, ?, ?)")
    .run(req.class.code, title, content.kind, content.body ?? null, content.file ?? null);
  res.status(201).json({ id: Number(lastInsertRowid), title, kind: content.kind });
});

classes.delete("/:code/materials/:id", teacherOnly, async (req, res) => {
  const { id } = await findMaterial(req.class.code, req.params.id);
  await db.prepare("DELETE FROM materials WHERE id = ?").run(id); // its questions go too (ON DELETE CASCADE)
  res.status(204).end();
});

// Finds the name behind a question. Questions from before the student gave a name stay anonymous.
const WITH_NAME = `JOIN materials m ON m.id = q.material_id
       LEFT JOIN students s ON s.class_code = m.class_code AND s.student_id = q.student_id AND q.created_at >= s.joined_at`;

classes.get("/:code/insights", teacherOnly, async (req, res) => {
  const code = req.class.code;
  const totals = await db
    .prepare(
      `SELECT COUNT(*) AS total, COUNT(DISTINCT q.student_id) AS students,
              COALESCE(SUM(q.kind = 'question'), 0) AS questions
       FROM questions q JOIN materials m ON m.id = q.material_id WHERE m.class_code = ?`,
    )
    .get(code);
  // "stuck" = students who needed more than the first explanation.
  const topicRows = await db
    .prepare(
      `SELECT m.id AS materialId, m.title AS material, MIN(q.selection) AS selection, MIN(q.place) AS place,
              COUNT(DISTINCT q.student_id) AS students,
              COUNT(DISTINCT CASE WHEN q.kind != 'highlight' THEN q.student_id END) AS stuck,
              json_group_array(DISTINCT s.name) AS names
       FROM questions q ${WITH_NAME} WHERE m.class_code = ?
       AND q.topic NOT IN ('', lower(m.title)) GROUP BY m.id, q.topic ORDER BY students DESC, stuck DESC, MAX(q.id) DESC LIMIT 12`,
    )
    .all(code);
  const topics = topicRows.map((t) => ({ ...t, names: JSON.parse(t.names).filter(Boolean) }));
  const recent = await db
    .prepare(
      `SELECT q.id, q.question, CASE WHEN q.topic = '' THEN NULL ELSE q.selection END AS selection, q.place, q.type, s.name AS student, m.title AS material, q.created_at AS createdAt
       FROM questions q ${WITH_NAME}
       WHERE m.class_code = ? AND q.kind = 'question' ORDER BY q.id DESC LIMIT 100`,
    )
    .all(code);
  const types = await db
    .prepare(
      `SELECT q.type, COUNT(*) AS count, COUNT(DISTINCT q.student_id) AS students
       FROM questions q JOIN materials m ON m.id = q.material_id
       WHERE m.class_code = ? AND q.type IS NOT NULL GROUP BY q.type ORDER BY count DESC`,
    )
    .all(code);
  const roster = await db
    .prepare(
      `SELECT s.id, s.name, COUNT(q.id) AS asked, COUNT(DISTINCT CASE WHEN q.kind != 'highlight' AND q.topic != '' THEN q.topic END) AS stuck
       FROM students s LEFT JOIN questions q ON q.student_id = s.student_id AND q.created_at >= s.joined_at
            AND q.material_id IN (SELECT id FROM materials WHERE class_code = s.class_code)
       WHERE s.class_code = ? GROUP BY s.id ORDER BY stuck DESC, asked DESC, s.name COLLATE NOCASE`,
    )
    .all(code);
  const { plan, plan_at: planAt } = req.class;
  res.json({ ...totals, types, topics, recent, roster, plan: plan && { ...JSON.parse(plan), createdAt: planAt } });
  sortNewQuestions(code).catch((err) => console.warn(`Questions not sorted yet, trying again later: ${err.message}`)); // runs after the response; the next refresh shows the result
});

async function findStudent(req) {
  const student = await db
    .prepare("SELECT * FROM students WHERE id = ? AND class_code = ?")
    .get(Number(req.params.id) || 0, req.class.code);
  if (!student) throw fail(404, "That student isn't in this class.");
  return student;
}

classes.get("/:code/students/:id", teacherOnly, async (req, res) => {
  const student = await findStudent(req);
  const questions = await db
    .prepare(
      `SELECT q.id, q.kind, CASE WHEN q.topic = '' THEN NULL ELSE q.selection END AS selection, q.question, q.place, m.title AS material
       FROM questions q JOIN materials m ON m.id = q.material_id
       WHERE m.class_code = ? AND q.student_id = ? AND q.created_at >= ? ORDER BY q.id DESC LIMIT 100`,
    )
    .all(req.class.code, student.student_id, student.joined_at);
  res.json(questions);
});

classes.delete("/:code/students/:id", teacherOnly, async (req, res) => {
  const student = await findStudent(req);
  await db
    .prepare("DELETE FROM questions WHERE student_id = ? AND material_id IN (SELECT id FROM materials WHERE class_code = ?)")
    .run(student.student_id, req.class.code);
  await db.prepare("DELETE FROM students WHERE id = ?").run(student.id);
  res.status(204).end();
});

// Typed questions are sorted in batches, at most once a minute per class, to use few AI requests.
const SORT_EVERY_MS = 60_000;
const lastSorted = new Map();

async function sortNewQuestions(code) {
  if (Date.now() - (lastSorted.get(code) ?? 0) < SORT_EVERY_MS) return;
  const rows = await db
    .prepare(
      `SELECT q.id, q.question, substr(q.selection, 1, 150) AS about FROM questions q JOIN materials m ON m.id = q.material_id
       WHERE m.class_code = ? AND q.type IS NULL ORDER BY q.id LIMIT 50`,
    )
    .all(code);
  if (rows.length === 0) return;
  lastSorted.set(code, Date.now());
  const save = db.prepare("UPDATE questions SET type = ? WHERE id = ?");
  for (const { id, type } of await sortQuestions(code, rows)) await save.run(type, id);
}

classes.post("/:code/plan", teacherOnly, async (req, res) => {
  const rows = await db
    .prepare(
      `SELECT q.student_id AS student, q.kind, CASE WHEN q.topic = '' THEN NULL ELSE q.selection END AS selection, q.question, m.title AS material
       FROM questions q JOIN materials m ON m.id = q.material_id WHERE m.class_code = ? ORDER BY q.id DESC LIMIT 150`,
    )
    .all(req.class.code);
  if (rows.length === 0) throw fail(400, "No questions yet. Share the class code with your students first.");
  const plan = await planNextClass(req.class.code, rows);
  const createdAt = new Date().toISOString();
  await db
    .prepare("UPDATE classes SET plan = ?, plan_at = ? WHERE code = ?")
    .run(JSON.stringify(plan), createdAt, req.class.code);
  res.json({ ...plan, createdAt });
});

/** For routes outside /api/classes, where the class code is in the body. */
export async function isTeacherOf(code, req) {
  const found = await db.prepare("SELECT * FROM classes WHERE code = ?").get(code);
  return Boolean(found) && isTeacher(req, found);
}
export async function requireTeacherOf(code, req) {
  if (!(await isTeacherOf(code, req))) throw fail(403, "Join the class with your name first.");
}

/** The signed-in person's student record in a class, on any device. */
export async function ownRecord(code, req) {
  if (!req.user) return undefined;
  return await db.prepare("SELECT * FROM students WHERE class_code = ? AND user_id = ?").get(code, req.user.id);
}

/** Save what a student asked so it shows up on the teacher's dashboard. */
export async function saveQuestion({ classCode, materialId, studentId, mode, selection, question, general, place }) {
  const joined = await db
    .prepare("SELECT 1 FROM students WHERE class_code = ? AND student_id = ?")
    .get(classCode, studentId);
  if (!joined) throw fail(403, "Enter your name on the class page first.");
  const kind = question ? "question" : mode === "deep" ? "deeper" : "highlight";
  const type = { highlight: "meaning", deeper: "depth", question: null }[kind]; // typed questions are sorted by AI later
  const topic = general ? "" : selection.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, "") || selection;
  await db
    .prepare(
      "INSERT INTO questions (material_id, student_id, kind, type, selection, topic, question, place) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(materialId, studentId, kind, type, selection, topic, question ?? null, place);
}
