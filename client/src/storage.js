// What this browser remembers. Replaced by real accounts when login is added.
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

/** A random id that links this browser to the name the student gave. */
export function studentId() {
  let id = read("classlens:student");
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
    write("classlens:student", id);
  }
  return id;
}

/** Classes this browser can manage: { CODE: { name, key } } */
export const taughtClasses = () => read("classlens:teaching", {});
export const teacherKey = (code) => taughtClasses()[code]?.key;
export const rememberTaught = (code, name, key) => write("classlens:teaching", { ...taughtClasses(), [code]: { name, key } });

/** Notes this student has opened in a class, newest first: [{ id, title }] */
export const openedNotes = (code) => read(`classlens:opened:${code}`, []);
export const rememberOpened = (code, id, title) =>
  write(`classlens:opened:${code}`, [{ id, title }, ...openedNotes(code).filter((n) => n.id !== id)].slice(0, 100));

/** Questions and answers about one material, so a refresh doesn't lose them. */
export const savedThreads = (key) => read(`classlens:threads:${key}`, []);
export function saveThreads(key, threads) {
  // A question that was still waiting for its answer can't continue after a refresh.
  const done = threads.filter((t) => t.messages.some((m) => m.role === "assistant")).slice(-50);
  try {
    write(
      `classlens:threads:${key}`,
      done.map((t) => ({ ...t, loading: false, error: "" })),
    );
  } catch {
    // Storage is full or blocked: the page still works, it just won't remember.
  }
}

/** The last scanned code, so visiting another page doesn't lose it. */
export const savedScan = () => read("classlens:scan", null);
export const saveScan = (doc) => write("classlens:scan", doc);

/** Classes this student has joined: [{ code, name, student }], newest first */
export const joinedClasses = () => read("classlens:joined", []);
export const forgetClass = (code) =>
  write(
    "classlens:joined",
    joinedClasses().filter((c) => c.code !== code),
  );
export const studentName = (code) => joinedClasses().find((c) => c.code === code)?.student;
export const rememberJoined = (code, name, student) =>
  write("classlens:joined", [{ code, name, student }, ...joinedClasses().filter((c) => c.code !== code)].slice(0, 20));
