// In development Vite proxies /api to the Express server.
// In production set VITE_API_URL to the backend URL (e.g. your Railway app).
const BASE = import.meta.env.VITE_API_URL || "";

async function request(path, options) {
  // "include" sends the session cookie even when the API is on another domain (VITE_API_URL).
  const res = await fetch(`${BASE}${path}`, { credentials: "include", ...options }).catch(() => {
    throw new Error("Can't reach the server. Check your connection and try again.");
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
  return data;
}

const json = (body, headers) => ({
  method: "POST",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});
// Only when this browser has the key. A signed-in owner is recognised from the session instead.
const asTeacher = (key) => (key ? { "x-teacher-key": key } : {});
const classPath = (code) => `/api/classes/${encodeURIComponent(code)}`;

export const api = {
  // Signing in (see auth.jsx for what the server returns)
  me: () => request("/api/auth/me"),
  signInWithGoogle: (credential) => request("/api/auth/google", json({ credential })),
  signOut: () => request("/api/auth/logout", { method: "POST" }),
  myClasses: () => request("/api/me/classes"),
  claim: (body) => request("/api/me/claim", json(body)),

  // Margin notes, saved to the account
  getNotes: (code, id) => request(`${classPath(code)}/materials/${encodeURIComponent(id)}/notes`),
  saveNote: (code, id, note) =>
    request(`${classPath(code)}/materials/${encodeURIComponent(id)}/notes/${note.id}`, { ...json(note), method: "PUT" }),
  deleteNote: (code, id, noteId) =>
    request(`${classPath(code)}/materials/${encodeURIComponent(id)}/notes/${noteId}`, { method: "DELETE" }),

  health: () => request("/api/health"),
  stats: () => request("/api/stats"),
  sample: () => request("/api/sample"),
  capture: (file) => {
    const form = new FormData();
    form.append("image", file);
    return request("/api/capture", { method: "POST", body: form });
  },
  explain: (body, key) => request("/api/explain", json(body, key && asTeacher(key))),

  // Classes: anyone with the code
  createClass: (name) => request("/api/classes", json({ name })),
  getClass: (code) => request(classPath(code)),
  joinClass: (code, studentId, name) => request(`${classPath(code)}/students`, json({ studentId, name })),
  getMaterial: (code, id) => request(`${classPath(code)}/materials/${encodeURIComponent(id)}`),
  materialFileUrl: (code, id) => `${BASE}${classPath(code)}/materials/${encodeURIComponent(id)}/file`,

  // With a teacher key, an existing guide is replaced by a new one.
  makeGuide: (code, id, again, key) =>
    request(`${classPath(code)}/materials/${encodeURIComponent(id)}/guide`, json({ again }, asTeacher(key))),

  // Classes: teacher only
  addFile: (code, key, file) => {
    const form = new FormData();
    form.append("file", file);
    return request(`${classPath(code)}/materials`, { method: "POST", headers: asTeacher(key), body: form });
  },
  addText: (code, key, title, text) => request(`${classPath(code)}/materials`, json({ title, text }, asTeacher(key))),
  removeMaterial: (code, key, id) => request(`${classPath(code)}/materials/${id}`, { method: "DELETE", headers: asTeacher(key) }),
  insights: (code, key) => request(`${classPath(code)}/insights`, { headers: asTeacher(key) }),
  studentQuestions: (code, key, id) => request(`${classPath(code)}/students/${id}`, { headers: asTeacher(key) }),
  removeStudent: (code, key, id) => request(`${classPath(code)}/students/${id}`, { method: "DELETE", headers: asTeacher(key) }),
  makePlan: (code, key) => request(`${classPath(code)}/plan`, json({}, asTeacher(key))),
};
