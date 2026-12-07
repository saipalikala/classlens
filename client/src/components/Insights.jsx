import { useState } from "react";
import ClassPlan from "./ClassPlan.jsx";
import Students from "./Students.jsx";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const where = (x) => [x.material, x.place].filter(Boolean).join(", ");

// What each kind of question tells the teacher.
const TYPES = {
  meaning: { label: "What does it mean?", tip: "Define new terms in simple words before using them." },
  depth: { label: "Explain it in more depth", tip: "One explanation wasn't enough. Slow down on these." },
  how: { label: "How does it work?", tip: "Go through it step by step on the board." },
  why: { label: "Why is it like this?", tip: "Give the reason before the rule." },
  example: { label: "Can I see an example?", tip: "Start with a real example, then the theory." },
  compare: { label: "What's the difference?", tip: "Put the two side by side." },
  use: { label: "When do I use it?", tip: "Show a real problem it solves." },
  other: { label: "Something else", tip: "Read these below." },
};

function nameList(names) {
  if (names.length <= 4) return names.join(", ");
  return `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
}

const Bar = ({ share }) => (
  <div className="mt-1.5 h-1.5 rounded-full bg-stone-200/70">
    <div className="h-full rounded-full bg-brand" style={{ width: `${share * 100}%` }} />
  </div>
);

/** Teacher side: what kind of questions students ask, where they get stuck, and what to do next. */
export default function Insights({ code, secret, data, onChange }) {
  const [filter, setFilter] = useState("");
  const mostAsked = data.types[0]?.count ?? 1;
  const mostStudents = data.topics[0]?.students ?? 1;
  const typedKinds = Object.keys(TYPES).filter((t) => data.recent.some((q) => q.type === t));
  const active = typedKinds.includes(filter) ? filter : "";
  const questions = active ? data.recent.filter((q) => q.type === active) : data.recent;
  const unsorted = data.recent.filter((q) => !q.type).length;

  return (
    <div className="min-w-0 space-y-14">
      <p className="text-[15px] text-stone-600">
        {data.total === 0
          ? "No questions yet. This page fills up by itself as students highlight and ask."
          : `${plural(data.students, "student")} asked the AI ${plural(data.total, "time")}, including ${plural(data.questions, "typed question")}.`}
      </p>

      <ClassPlan code={code} secret={secret} plan={data.plan} disabled={data.total === 0} onChange={onChange} />

      <Students code={code} secret={secret} students={data.roster} onChange={onChange} />

      {data.types.length > 0 && (
        <section>
          <h2 className="text-[17px] font-semibold text-ink">What kind of questions they ask</h2>
          <ul className="mt-4 space-y-5">
            {data.types.map((t) => (
              <li key={t.type}>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-[15px] text-ink">{TYPES[t.type].label}</span>
                  <span className="shrink-0 text-[13px] tabular-nums text-stone-600">
                    {plural(t.count, "time")}, {plural(t.students, "student")}
                  </span>
                </div>
                <Bar share={t.count / mostAsked} />
                <p className="mt-1 text-[13px] text-stone-500">{TYPES[t.type].tip}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.topics.length > 0 && (
        <section>
          <h2 className="text-[17px] font-semibold text-ink">Where they get stuck</h2>
          <ol className="mt-4 space-y-5">
            {data.topics.map((t) => (
              <li key={`${t.materialId}:${t.selection}`}>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="line-clamp-2 min-w-0 break-words text-[15px] text-ink">{t.selection}</span>
                  <span className="shrink-0 text-right text-[13px] tabular-nums text-stone-600">
                    {plural(t.students, "student")}
                    {t.stuck > 0 && `, ${t.stuck} needed more help`}
                  </span>
                </div>
                <Bar share={t.students / mostStudents} />
                {t.names.length > 0 && (
                  <p title={t.names.join(", ")} className="mt-1 break-words text-[13px] text-stone-700">
                    {nameList(t.names)}
                  </p>
                )}
                <p className="mt-0.5 truncate text-[13px] text-stone-500">{where(t)}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {data.recent.length > 0 && (
        <section>
          <h2 className="text-[17px] font-semibold text-ink">Questions they typed</h2>
          {typedKinds.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {["", ...typedKinds].map((t) => (
                <button
                  key={t}
                  onClick={() => setFilter(t)}
                  aria-pressed={active === t}
                  className={`rounded-full px-3 py-1 text-[13px] ${active === t ? "bg-ink text-white" : "bg-stone-200/60 text-stone-700 hover:bg-stone-200"}`}
                >
                  {t ? TYPES[t].label : "All"}
                </button>
              ))}
            </div>
          )}
          {unsorted > 0 && <p className="mt-2 text-[13px] text-stone-500">{plural(unsorted, "new question")} will be sorted within a minute or so.</p>}
          <ul className="mt-3 divide-y divide-stone-200 border-y border-stone-200">
            {questions.map((q) => (
              <li key={q.id} className="py-3.5">
                <p className="break-words text-[15px] text-ink">{q.question}</p>
                <p className="mt-1 line-clamp-1 text-[13px] text-stone-500">
                  {q.student && <span className="text-stone-700">{q.student}, </span>}
                  {q.student ? "about" : "About"} “{q.selection}” in {where(q)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
