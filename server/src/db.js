// The database lives in Turso's cloud SQLite (free tier) when TURSO_URL is set,
// and in a local file otherwise, so `npm run dev` on the laptop still works.
//
// The thin wrapper below keeps the existing shape — `db.prepare(sql).get(args)` — but every call
// is now async, because talking to Turso goes over the network. Callers must `await` every query.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";

const here = path.dirname(fileURLToPath(import.meta.url));

function makeClient() {
  if (process.env.TURSO_URL) {
    return createClient({ url: process.env.TURSO_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  const dataDir = process.env.DATA_DIR || path.resolve(here, "../data");
  fs.mkdirSync(dataDir, { recursive: true });
  return createClient({ url: `file:${path.join(dataDir, "classlens.db")}` });
}

const client = makeClient();

// A statement exposes the same three methods as node:sqlite's prepared statements, but async.
// `.get` → first row, `.all` → all rows, `.run` → { changes, lastInsertRowid }.
function statement(sql) {
  return {
    async get(...args) {
      const r = await client.execute({ sql, args });
      return r.rows[0];
    },
    async all(...args) {
      const r = await client.execute({ sql, args });
      return r.rows;
    },
    async run(...args) {
      const r = await client.execute({ sql, args });
      return { changes: r.rowsAffected, lastInsertRowid: r.lastInsertRowid };
    },
  };
}

export const db = {
  prepare: statement,
  /** Runs a multi-statement SQL script. Used for the schema below. */
  async exec(sql) {
    const parts = sql
      .split(/;\s*(?=\n|$)/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const part of parts) await client.execute(part);
  },
};

// ---- Schema ---- the SQL is unchanged from the node:sqlite version, only the driver differs.
await db.exec(`
  CREATE TABLE IF NOT EXISTS classes (
    code             TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    teacher_key_hash TEXT NOT NULL,
    created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );

  CREATE TABLE IF NOT EXISTS materials (
    id         INTEGER PRIMARY KEY,
    class_code TEXT NOT NULL REFERENCES classes(code) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    kind       TEXT NOT NULL CHECK (kind IN ('pdf', 'text')),
    body       TEXT,
    file       BLOB,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );

  CREATE TABLE IF NOT EXISTS students (
    id         INTEGER PRIMARY KEY,
    class_code TEXT NOT NULL REFERENCES classes(code) ON DELETE CASCADE,
    student_id TEXT NOT NULL,
    name       TEXT NOT NULL,
    joined_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (class_code, student_id)
  );

  CREATE TABLE IF NOT EXISTS questions (
    id          INTEGER PRIMARY KEY,
    material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    student_id  TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('highlight', 'deeper', 'question')),
    selection   TEXT NOT NULL,
    topic       TEXT NOT NULL,
    question    TEXT,
    place       TEXT,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );

  CREATE INDEX IF NOT EXISTS idx_materials_class ON materials(class_code);
  CREATE INDEX IF NOT EXISTS idx_questions_material ON questions(material_id);

  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY,
    google_id  TEXT NOT NULL UNIQUE,
    email      TEXT NOT NULL,
    name       TEXT NOT NULL,
    picture    TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id         TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notes (
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    note_id     TEXT NOT NULL,
    data        TEXT NOT NULL,
    PRIMARY KEY (user_id, material_id, note_id)
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`);

// Columns added after the first version. Existing databases get them without losing data.
async function addColumn(table, column, type = "TEXT") {
  const exists = await db.prepare("SELECT 1 FROM pragma_table_info(?) WHERE name = ?").get(table, column);
  if (!exists) await client.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  return !exists;
}

await addColumn("materials", "guide");
await addColumn("classes", "plan");
await addColumn("classes", "plan_at");
if (await addColumn("questions", "type")) {
  await client.execute("UPDATE questions SET type = CASE kind WHEN 'highlight' THEN 'meaning' WHEN 'deeper' THEN 'depth' END");
}
await addColumn("classes", "owner_id", "INTEGER REFERENCES users(id) ON DELETE SET NULL");
await addColumn("students", "user_id", "INTEGER REFERENCES users(id) ON DELETE SET NULL");
await client.execute("CREATE INDEX IF NOT EXISTS idx_classes_owner ON classes(owner_id)");
await client.execute(
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_students_user ON students(class_code, user_id) WHERE user_id IS NOT NULL",
);
