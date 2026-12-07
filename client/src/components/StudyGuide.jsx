import { useState } from "react";
import { api } from "../api.js";

const PLACE = "Study guide";
const heading = "mt-12 text-[19px] font-semibold tracking-tight text-ink";

/** Summary, main concepts, must-know points and practice questions for one material. */
export default function StudyGuide({ code, id, secret, guide, onGuide, onExplain }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function create(again) {
    setLoading(true);
    setError("");
    try {
      onGuide(await api.makeGuide(code, id, again ? secret : undefined));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (!guide) {
    return (
      <div className="mx-auto max-w-sm pt-[10vh] text-center">
        <h2 className="text-[22px] font-semibold tracking-tight text-ink">Get the main ideas first</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-stone-500">
          A summary, the main concepts, what you must know, and questions to test yourself.
        </p>
        <button
          onClick={() => create(false)}
          disabled={loading}
          className="mt-6 rounded-full bg-ink px-5 py-2.5 text-[15px] font-medium text-white hover:bg-stone-800 disabled:bg-stone-200 disabled:text-stone-600"
        >
          {loading ? "Reading the material…" : "Create study guide"}
        </button>
        {loading && <p className="mt-3 text-[13px] text-stone-500">This can take up to a minute. It's made once for the whole class.</p>}
        {error && <p className="mt-3 text-[13.5px] text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <article className="mx-auto max-w-[68ch] pb-10 text-[16px] leading-[1.7] text-stone-800">
      <h2 className="text-[19px] font-semibold tracking-tight text-ink">Summary</h2>
      <p data-block data-place={PLACE} className="mt-2">
        {guide.summary}
      </p>

      <h2 className={heading}>Main concepts</h2>
      <ul className="mt-3 divide-y divide-stone-200 border-y border-stone-200">
        {guide.concepts.map((c, i) => (
          <li key={i} className="flex items-start justify-between gap-4 py-4">
            <div data-block data-place={PLACE} className="min-w-0">
              <h3 className="font-semibold text-ink">
                <span className={c.important ? "marker" : ""}>{c.name}</span>
              </h3>
              <p className="mt-0.5">{c.explanation}</p>
            </div>
            <button
              onClick={() => onExplain({ selection: c.name, context: `${c.name}: ${c.explanation}`, place: PLACE, mode: "quick" })}
              aria-label={`Explain ${c.name}`}
              className="shrink-0 rounded-full border border-stone-200 px-3 py-1 text-[13px] leading-normal text-stone-600 hover:border-stone-400 hover:text-ink"
            >
              Explain
            </button>
          </li>
        ))}
      </ul>
      {guide.concepts.some((c) => c.important) && (
        <p className="mt-2 text-[13px] text-stone-500">
          Learn the <span className="marker">marked</span> ones first. The rest builds on them.
        </p>
      )}

      {guide.mustKnow.length > 0 && (
        <>
          <h2 className={heading}>Must know</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-brand">
            {guide.mustKnow.map((point, i) => (
              <li key={i} data-block data-place={PLACE} className="pl-1">
                {point}
              </li>
            ))}
          </ul>
        </>
      )}

      {guide.practice.length > 0 && (
        <>
          <h2 className={heading}>Test yourself</h2>
          <div className="mt-3 divide-y divide-stone-200 border-y border-stone-200">
            {guide.practice.map((q, i) => (
              <details key={i} className="group py-3.5">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-ink">
                  <span>{q.question}</span>
                  <span className="shrink-0 pt-0.5 text-[13px] text-stone-500 group-open:hidden">Show answer</span>
                  <span className="hidden shrink-0 pt-0.5 text-[13px] text-stone-500 group-open:inline">Hide answer</span>
                </summary>
                <p data-block data-place={PLACE} className="mt-2 text-stone-600">
                  {q.answer}
                </p>
              </details>
            ))}
          </div>
        </>
      )}

      <p className="mt-10 text-[13px] text-stone-500">
        Written by AI from this material. If something differs from the notes, trust the notes.
        {secret && (
          <button onClick={() => create(true)} disabled={loading} className="ml-2 underline underline-offset-4 hover:text-ink">
            {loading ? "Writing a new one…" : "Replace it with a new one"}
          </button>
        )}
      </p>
      {error && <p className="mt-2 text-[13.5px] text-red-600">{error}</p>}
    </article>
  );
}
