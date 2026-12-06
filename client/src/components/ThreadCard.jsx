import { useState } from "react";
import { ArrowUpIcon, XIcon } from "./Icons.jsx";

const MODEL_NAME = { "claude-haiku-5-5": "Haiku", "claude-sonnet-5-5": "Sonnet" };

function Meta({ model, cached, costUsd }) {
  return (
    <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-stone-400">
      <span>{MODEL_NAME[model] || model}</span>
      <span>·</span>
      {cached ? (
        <span className="flex items-center gap-1 text-brand-ink">
          <span className="h-1.5 w-1.5 rounded-full bg-brand" /> cached, free
        </span>
      ) : (
        <span>${costUsd?.toFixed(5)}</span>
      )}
    </p>
  );
}

/** One side thread: a private mini-conversation about one highlight. */
export default function ThreadCard({ thread, onAsk, onDeeper, onClose, onHover }) {
  const [question, setQuestion] = useState("");
  const hasAnswer = thread.messages.some((m) => m.role === "assistant");
  const alreadyDeep = thread.messages.some((m) => m.tier === "deep");

  function submit(e) {
    e.preventDefault();
    if (!question.trim() || thread.loading) return;
    onAsk(thread.id, question.trim());
    setQuestion("");
  }

  return (
    <div
      onMouseEnter={() => onHover(thread.lines)}
      onMouseLeave={() => onHover(null)}
      className="animate-pop-in group rounded-2xl border border-stone-200 bg-white p-4 transition hover:border-stone-300"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 border-l-2 border-brand pl-2.5">
          <code className="line-clamp-2 font-mono text-[12.5px] text-ink">{thread.selection}</code>
          <p className="mt-0.5 text-[11.5px] text-stone-400">
            Line {thread.lines[0] + 1}
            {thread.lines[1] !== thread.lines[0] ? `–${thread.lines[1] + 1}` : ""}
          </p>
        </div>
        <button
          onClick={() => onClose(thread.id)}
          className="rounded-full p-1 text-stone-300 opacity-0 transition hover:bg-stone-100 hover:text-stone-600 group-hover:opacity-100"
          aria-label="Close thread"
        >
          <XIcon width={14} height={14} />
        </button>
      </div>

      <div className="mt-3 space-y-3">
        {thread.messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl bg-stone-100 px-3 py-1.5 text-[14px] text-ink">{m.content}</p>
            </div>
          ) : (
            <div key={i}>
              <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-stone-700">{m.content}</p>
              <Meta model={m.model} cached={m.cached} costUsd={m.costUsd} />
            </div>
          ),
        )}
        {thread.loading && (
          <div className="flex gap-1 py-1" aria-label="Thinking">
            {[0, 1, 2].map((d) => (
              <span key={d} className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-300" style={{ animationDelay: `${d * 150}ms` }} />
            ))}
          </div>
        )}
        {thread.error && <p className="text-[13px] text-red-600">{thread.error}</p>}
      </div>

      {hasAnswer && !thread.loading && (
        <div className="mt-4">
          {!alreadyDeep && (
            <button onClick={() => onDeeper(thread.id)} className="mb-2.5 text-[12.5px] text-stone-500 underline-offset-4 hover:text-ink hover:underline">
              Still confused? Go deeper
            </button>
          )}
          <form onSubmit={submit} className="flex items-center gap-1 rounded-full border border-stone-200 py-1 pl-3.5 pr-1 focus-within:border-stone-300">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a follow-up"
              className="min-w-0 flex-1 bg-transparent text-[13.5px] placeholder:text-stone-400 focus:outline-none"
            />
            <button
              disabled={!question.trim()}
              aria-label="Send"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-white disabled:bg-stone-100 disabled:text-stone-300"
            >
              <ArrowUpIcon width={14} height={14} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
