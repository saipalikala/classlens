import { useState } from "react";
import { api } from "../api.js";

const when = (iso) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const PARTS = [
  ["confusion", "What confuses them"],
  ["explain", "Explain it like this"],
  ["deeper", "Then go deeper"],
  ["check", "Ask the class"],
];

/** AI reads what students asked and suggests how to explain it next time. Saved until the teacher updates it. */
export default function ClassPlan({ code, secret, plan, disabled, onChange }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    setLoading(true);
    setError("");
    try {
      await api.makePlan(code, secret);
      await onChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-ink">Plan for your next class</h2>
        <button
          onClick={create}
          disabled={disabled || loading}
          className="rounded-full bg-ink px-4 py-2 text-[14px] font-medium text-white hover:bg-stone-800 disabled:bg-stone-200 disabled:text-stone-600"
        >
          {loading ? "Reading the questions…" : plan ? "Update plan" : "Create plan"}
        </button>
      </div>
      {error && <p className="mt-2 text-[13.5px] text-red-600">{error}</p>}
      {!plan ? (
        <p className="mt-1 max-w-[60ch] text-[14px] text-stone-500">
          {disabled
            ? "When students have asked something, you can get suggestions here on what to explain again, and how."
            : "Get suggestions on what to explain again, and how, based on what students asked."}
        </p>
      ) : (
        <div className="mt-4 rounded-2xl bg-brand-soft p-5 text-[15px] leading-relaxed text-stone-800 sm:p-6">
          <p>{plan.level}</p>
          {plan.concepts.map((c, i) => (
            <div key={i} className="mt-6 border-t border-brand/40 pt-5">
              <h3 className="text-[17px] font-semibold text-ink">{c.concept}</h3>
              <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-[150px_1fr] sm:gap-y-3">
                {PARTS.map(([key, label]) => (
                  <div key={key} className="contents">
                    <dt className="mt-2 text-[13.5px] text-stone-600 sm:mt-0.5">{label}</dt>
                    <dd>{c[key]}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
          <p className="mt-6 text-[12.5px] text-stone-600">Written by AI from your students' questions, {when(plan.createdAt)}.</p>
        </div>
      )}
    </section>
  );
}
