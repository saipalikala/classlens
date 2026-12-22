// End-to-end tests for the HTTP API. They run the real Express app against a throwaway local
// SQLite file, with the AI in demo mode, so no network, no API key and no Turso are needed.
// This is the same path a class actually uses: create a class, join it, upload a note, ask about it,
// and see the question on the teacher's dashboard.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Configure the app BEFORE importing it: demo AI, a temp database, no Turso.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "classlens-test-"));
process.env.DATA_DIR = tmpDir;
process.env.MOCK_AI = "true";
process.env.AI_PROVIDER = "gemini";
delete process.env.TURSO_URL;
delete process.env.TURSO_AUTH_TOKEN;

const { app } = await import("../src/index.js");

let server;
let base;
const api = (p, options) => fetch(`${base}${p}`, options);
const json = (body, headers) => ({
  method: "POST",
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

before(async () => {
  server = app.listen(0);
  await once(server, "listening");
  base = `http://localhost:${server.address().port}`;
});

after(() => {
  server?.close();
  // Best-effort cleanup. On Windows the open SQLite file handle can block removal; the OS clears
  // its temp directory anyway, so a failure here must not fail the test run.
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    /* ignore: temp dir is reclaimed by the OS */
  }
});

test("health check reports demo mode", async () => {
  const res = await api("/api/health");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.mock, true); // no API key in tests -> demo mode
});

test("a class needs a name", async () => {
  const res = await api("/api/classes", json({ name: "" }));
  assert.equal(res.status, 400);
});

test("full flow: create a class, join it, add a note, ask about it, see it on the dashboard", async () => {
  // 1. Teacher creates a class and gets a secret key.
  let res = await api("/api/classes", json({ name: "Operating Systems" }));
  assert.equal(res.status, 201);
  const { code, teacherKey } = await res.json();
  assert.match(code, /^[A-Z0-9]{6}$/);
  assert.ok(teacherKey);

  // 2. A stranger without the key cannot open the dashboard.
  res = await api(`/api/classes/${code}/insights`, { headers: { "x-teacher-key": "wrong-key" } });
  assert.equal(res.status, 403);

  // 3. A student joins with a name.
  res = await api(`/api/classes/${code}/students`, json({ studentId: "stu-1", name: "Sai" }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).name, "Sai");

  // 4. Joining without a name is rejected.
  res = await api(`/api/classes/${code}/students`, json({ studentId: "stu-2", name: "" }));
  assert.equal(res.status, 400);

  // 5. The teacher uploads a text material.
  res = await api(
    `/api/classes/${code}/materials`,
    json({ title: "Processes", text: "A context switch saves one task's registers and loads another's." }, { "x-teacher-key": teacherKey }),
  );
  assert.equal(res.status, 201);
  const materialId = (await res.json()).id;

  // 6. The student highlights a phrase and gets an explanation (mock answer, no real AI).
  res = await api(
    "/api/explain",
    json({ selection: "context switch", context: "A context switch saves one task's registers.", mode: "quick", classCode: code, materialId, studentId: "stu-1", place: "Line 1" }),
  );
  assert.equal(res.status, 200);
  const answer = await res.json();
  assert.ok(answer.answer, "the explanation has text");

  // 7. The question shows up on the teacher's dashboard, under the student's name.
  res = await api(`/api/classes/${code}/insights`, { headers: { "x-teacher-key": teacherKey } });
  assert.equal(res.status, 200);
  const insights = await res.json();
  assert.equal(insights.total, 1);
  assert.equal(insights.students, 1);
  assert.ok(insights.roster.some((s) => s.name === "Sai"));
});

test("explaining class material without joining is refused", async () => {
  // Make a class and material, then ask with a studentId that never joined.
  let res = await api("/api/classes", json({ name: "Databases" }));
  const { code, teacherKey } = await res.json();
  res = await api(`/api/classes/${code}/materials`, json({ title: "SQL", text: "A primary key is unique." }, { "x-teacher-key": teacherKey }));
  const materialId = (await res.json()).id;

  res = await api("/api/explain", json({ selection: "primary key", classCode: code, materialId, studentId: "never-joined" }));
  assert.equal(res.status, 403);
});

test("a free-standing explanation (no class) works for anyone", async () => {
  const res = await api("/api/explain", json({ selection: "recursion", context: "def f(n): return f(n-1)", mode: "quick" }));
  assert.equal(res.status, 200);
  assert.ok((await res.json()).answer);
});

test("explain rejects an empty selection", async () => {
  const res = await api("/api/explain", json({ selection: "   " }));
  assert.equal(res.status, 400);
});
