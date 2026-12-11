import { DatabaseSync } from "node:sqlite"; // built into Node, nothing to install
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// On a host like Railway, point DATA_DIR at a persistent volume or data is lost on every deploy.
const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || path.resolve(here, "../data");
fs.mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, "classlens.db"));

db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS classes (
    code             TEXT PRIMARY KEY,      -- what students type to join
    name             TEXT NOT NULL,
    teacher_key_hash TEXT NOT NULL,         -- we never store the key itself
    created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );

  CREATE TABLE IF NOT EXISTS materials (
    id         INTEGER PRIMARY KEY,
    class_code TEXT NOT NULL REFERENCES classes(code) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    kind       TEXT NOT NULL CHECK (kind IN ('pdf', 'text')),
    body       TEXT,                        -- for kind = 'text'
    file       BLOB,                        -- for kind = 'pdf'
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );

  -- Who joined which class. Names are only for the teacher and are never sent to the AI.
  CREATE TABLE IF NOT EXISTS students (
    id         INTEGER PRIMARY KEY,
    class_code TEXT NOT NULL REFERENCES classes(code) ON DELETE CASCADE,
    student_id TEXT NOT NULL,               -- random id kept in the student's browser
    name       TEXT NOT NULL,
    joined_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (class_code, student_id)
  );

  -- Everything students ask about a material.
  CREATE TABLE IF NOT EXISTS questions (
    id          INTEGER PRIMARY KEY,
    material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    student_id  TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('highlight', 'deeper', 'question')),
    selection   TEXT NOT NULL,
    topic       TEXT NOT NULL,              -- selection in lower case, for grouping; '' = nothing was highlighted
    question    TEXT,                       -- typed follow-up, only for kind = 'question'
    place       TEXT,                       -- e.g. "Page 3"
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );

  -- People who signed in with Google. Only what Google shares: never a password.
  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY,
    google_id  TEXT NOT NULL UNIQUE,         -- Google's id for the person ("sub"); stays the same if the email changes
    email      TEXT NOT NULL,
    name       TEXT NOT NULL,
    picture    TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );

  -- One row per signed-in browser. id is a hash of the cookie, so a stolen copy of this database
  -- can't be used to sign in as anyone.
  CREATE TABLE IF NOT EXISTS sessions (
    id         TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    expires_at TEXT NOT NULL
  );

  -- Margin notes saved to the account, so they appear on every device. The note itself is JSON.
  CREATE TABLE IF NOT EXISTS notes (
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    note_id     TEXT NOT NULL,
    data        TEXT NOT NULL,
    PRIMARY KEY (user_id, material_id, note_id)
  );

  CREATE INDEX IF NOT EXISTS idx_materials_class ON materials(class_code);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_questions_material ON questions(material_id);
`);

// Columns added after the first version. Existing databases get them without losing data.
function addColumn(table, column, type = "TEXT") {
  const exists = db.prepare("SELECT 1 FROM pragma_table_info(?) WHERE name = ?").get(table, column);
  if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  return !exists;
}

addColumn("materials", "guide"); // study guide as JSON, made once and shared by the class
addColumn("classes", "plan"); // latest plan for the next class, as JSON
addColumn("classes", "plan_at");
if (addColumn("questions", "type")) {
  db.exec("UPDATE questions SET type = CASE kind WHEN 'highlight' THEN 'meaning' WHEN 'deeper' THEN 'depth' END");
}

// Accounts: who owns a class, and which account a student record belongs to. Empty for people who never signed in.
addColumn("classes", "owner_id", "INTEGER REFERENCES users(id) ON DELETE SET NULL");
addColumn("students", "user_id", "INTEGER REFERENCES users(id) ON DELETE SET NULL");
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_classes_owner ON classes(owner_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_students_user ON students(class_code, user_id) WHERE user_id IS NOT NULL;
`);
