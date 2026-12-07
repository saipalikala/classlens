import { useState } from "react";
import { api } from "../api.js";
import { rememberJoined, studentId, studentName } from "../storage.js";

/** Asks for the student's name once per class, and says who will see it. */
export default function NameForm({ code, onDone }) {
  const [name, setName] = useState(studentName(code) ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const joined = await api.joinClass(code, studentId(), name);
      rememberJoined(joined.code, joined.className, joined.name);
      onDone(joined.name);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-6 pb-16 pt-[12vh]">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">What's your name?</h1>
      <p className="mt-3 text-[16px] leading-relaxed text-stone-500">
        Your teacher will see your name with what you highlight and ask, so they can help you. Classmates won't see it.
      </p>
      <form onSubmit={submit} className="mt-8 flex gap-2">
        <input
          autoFocus
          aria-label="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          autoComplete="name"
          placeholder="Full name"
          className="min-w-0 flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-[16px] placeholder:text-stone-400 focus:border-stone-400 focus:outline-none"
        />
        <button
          disabled={busy || name.trim().length < 2}
          className="rounded-2xl bg-ink px-6 text-[15px] font-medium text-white hover:bg-stone-800 disabled:bg-stone-200 disabled:text-stone-500"
        >
          Continue
        </button>
      </form>
      <p className="mt-3 text-[13px] text-stone-500">Add your roll number if a classmate has the same name.</p>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </main>
  );
}

/** Shows the page only once the student has given a name for this class. */
export function NeedsName({ code, children }) {
  const [name, setName] = useState(() => studentName(code));
  return name ? children : <NameForm code={code} onDone={setName} />;
}
