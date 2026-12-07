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

/** Classes this student has joined: [{ code, name, student }], newest first */
export const joinedClasses = () => read("classlens:joined", []);
export const studentName = (code) => joinedClasses().find((c) => c.code === code)?.student;
export const rememberJoined = (code, name, student) =>
  write("classlens:joined", [{ code, name, student }, ...joinedClasses().filter((c) => c.code !== code)].slice(0, 20));
