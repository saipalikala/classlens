import { useEffect, useState } from "react";
import { api } from "../api.js";
import { joinedClasses, studentName } from "../storage.js";
import ClassList from "../components/ClassList.jsx";
import NameForm from "../components/NameForm.jsx";

function JoinForm({ error, initial = "" }) {
  const [code, setCode] = useState(initial);

  return (
    <main className="mx-auto w-full max-w-md px-6 pb-16 pt-[12vh]">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">Join your class</h1>
      <p className="mt-3 text-[16px] text-stone-500">Enter the 6-character code your teacher shared.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          window.location.hash = `/class/${code}`;
        }}
        className="mt-8 flex gap-2"
      >
        <input
          autoFocus
          aria-label="Class code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
          maxLength={6}
          autoComplete="off"
          placeholder="ABC234"
          className="min-w-0 flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 font-mono text-lg tracking-[0.2em] placeholder:text-stone-300 focus:border-stone-400 focus:outline-none"
        />
        <button
          disabled={code.length !== 6}
          className="rounded-2xl bg-ink px-6 text-[15px] font-medium text-white hover:bg-stone-800 disabled:bg-stone-200 disabled:text-stone-500"
        >
          Join
        </button>
      </form>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <ClassList title="Your classes" path="class" classes={joinedClasses()} />
    </main>
  );
}

/** Student side: join with a code and a name, then pick something to read. */
export default function ClassPage({ code }) {
  const [room, setRoom] = useState(null);
  const [error, setError] = useState("");
  const [student, setStudent] = useState(() => studentName(code));

  useEffect(() => {
    if (!code) return;
    api.getClass(code).then(setRoom, (e) => setError(e.message));
  }, [code]);

  if (!code || error) return <JoinForm key={error} error={error} initial={code} />;
  if (!room) return <main className="pt-24 text-center text-[14px] text-stone-500">Opening the class…</main>;

  if (!student) return <NameForm code={code} onDone={setStudent} />;

  const day = (iso) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

  return (
    <main className="mx-auto w-full max-w-2xl px-6 pb-16 pt-14">
      <h1 className="break-words text-3xl font-semibold tracking-tight text-ink">{room.name}</h1>
      <p className="mt-3 text-[16px] text-stone-500">Open something to read, then highlight whatever you don't understand.</p>
      <p className="mt-2 text-[14px] text-stone-500">
        Joined as {student}.{" "}
        <button onClick={() => setStudent("")} className="underline underline-offset-4 hover:text-ink">
          Change name
        </button>
      </p>
      {room.materials.length === 0 ? (
        <p className="mt-10 text-[15px] text-stone-500">Your teacher hasn't added anything yet. Check back soon.</p>
      ) : (
        <ul className="mt-8 divide-y divide-stone-200 border-y border-stone-200">
          {room.materials.map((m) => (
            <li key={m.id}>
              <a href={`#/class/${room.code}/${m.id}`} className="group flex items-center justify-between gap-4 py-4">
                <span className="min-w-0">
                  <span className="block truncate text-[16px] text-ink">{m.title}</span>
                  <span className="text-[13px] text-stone-500">
                    {m.kind === "pdf" ? "PDF" : "Notes"}, added {day(m.createdAt)}
                  </span>
                </span>
                <span className="shrink-0 text-[14px] text-stone-500 group-hover:text-ink">Read</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
