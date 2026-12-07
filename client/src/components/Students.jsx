import { useEffect, useState } from "react";
import { api } from "../api.js";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const where = (x) => [x.material, x.place].filter(Boolean).join(", ");
const WHAT = { highlight: "Asked for an explanation", deeper: "Needed more depth" };

function Details({ code, secret, student, onRemoved }) {
  const [asked, setAsked] = useState(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);

  // Loads again when the student asks something new.
  useEffect(() => {
    api.studentQuestions(code, secret, student.id).then(setAsked, (e) => setError(e.message));
  }, [code, secret, student.id, student.asked]);

  async function remove() {
    try {
      await api.removeStudent(code, secret, student.id);
      onRemoved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="pb-5 pl-4">
      {error && <p className="text-[13.5px] text-red-600">{error}</p>}
      {asked?.length === 0 && <p className="text-[14px] text-stone-500">Joined, but hasn't asked anything yet.</p>}
      <ul className="space-y-3">
        {asked?.map((q) => (
          <li key={q.id}>
            <p className="break-words text-[14.5px] text-ink">{q.question ?? q.selection}</p>
            <p className="line-clamp-1 text-[13px] text-stone-500">
              {q.question ? `Typed question about “${q.selection}”` : WHAT[q.kind]}, {where(q)}
            </p>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex gap-4 text-[13px]">
        {confirming ? (
          <>
            <button onClick={remove} className="text-red-600">
              Remove {student.name} and all their questions
            </button>
            <button onClick={() => setConfirming(false)} className="text-stone-500">
              Keep
            </button>
          </>
        ) : (
          <button onClick={() => setConfirming(true)} className="text-stone-500 hover:text-red-600">
            Remove student
          </button>
        )}
      </div>
    </div>
  );
}

/** Teacher side: everyone who joined, those who needed the most help first. */
export default function Students({ code, secret, students, onChange }) {
  const [open, setOpen] = useState(null);
  if (students.length === 0) return null;

  return (
    <section>
      <h2 className="text-[17px] font-semibold text-ink">
        Students <span className="font-normal text-stone-500">{students.length}</span>
      </h2>
      <ul className="mt-3 divide-y divide-stone-200 border-y border-stone-200">
        {students.map((s) => (
          <li key={s.id}>
            <button
              onClick={() => setOpen(open === s.id ? null : s.id)}
              aria-expanded={open === s.id}
              className="flex w-full items-baseline justify-between gap-4 py-3.5 text-left hover:text-stone-600"
            >
              <span className="min-w-0 truncate text-[15px]">{s.name}</span>
              <span className="shrink-0 text-[13px] tabular-nums text-stone-600">
                {s.asked === 0 ? "Nothing asked yet" : `Asked ${plural(s.asked, "time")}`}
                {s.stuck > 0 && `, stuck on ${plural(s.stuck, "topic")}`}
              </span>
            </button>
            {open === s.id && (
              <Details
                code={code}
                secret={secret}
                student={s}
                onRemoved={() => {
                  setOpen(null);
                  onChange();
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
