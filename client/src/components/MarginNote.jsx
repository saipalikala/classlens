import { useEffect, useRef, useState } from "react";

/** A line to write on, like in a notebook. What the student types looks handwritten. */
export function WritingLine({ placeholder, autoFocus, disabled, onSubmit, onCancel }) {
  const [text, setText] = useState("");
  const input = useRef(null);

  useEffect(() => {
    if (autoFocus) input.current.focus({ preventScroll: true });
  }, [autoFocus]);

  useEffect(() => {
    input.current.style.height = "auto";
    input.current.style.height = `${input.current.scrollHeight}px`;
  }, [text]);

  function submit(e) {
    e?.preventDefault();
    if (!text.trim() || disabled) return;
    onSubmit(text.trim());
    setText("");
  }

  return (
    <form onSubmit={submit} className="flex items-end gap-2 border-b border-stone-400 focus-within:border-ink">
      <textarea
        ref={input}
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
          if (e.key === "Escape") onCancel?.();
        }}
        maxLength={500}
        aria-label={placeholder}
        placeholder={placeholder}
        className="min-w-0 flex-1 resize-none overflow-hidden bg-transparent pb-0.5 pt-1.5 font-hand text-[18px] leading-7 outline-none placeholder:text-stone-500"
      />
      <button disabled={!text.trim() || disabled} className="pb-1.5 text-[14px] font-medium disabled:text-stone-400">
        Ask
      </button>
    </form>
  );
}

/** One note in the margin: closed it is a short reminder, open it is the whole explanation. */
export default function MarginNote({ thread, open, onOpen, actions }) {
  const [copied, setCopied] = useState(false);
  const answers = thread.messages.filter((m) => m.role === "assistant");
  const typed = thread.messages.find((m) => m.role === "user")?.content;
  const detailed = answers.some((m) => m.tier === "deep");

  if (!open) {
    return (
      <button onClick={onOpen} className="block w-full rounded-md text-left hover:bg-fill">
        {thread.general ? (
          <span className="line-clamp-1 font-hand text-[17px] leading-6">{typed}</span>
        ) : (
          <span className="line-clamp-1 text-[14px] font-semibold">{thread.selection}</span>
        )}
        <span className="mt-0.5 line-clamp-2 text-[14px] leading-snug text-soft">
          {thread.loading ? "Writing…" : thread.error || answers[0]?.content}
        </span>
      </button>
    );
  }

  async function copy() {
    await navigator.clipboard.writeText(answers.at(-1).content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <article className="animate-pop-in">
      {!thread.general && <h3 className="line-clamp-3 break-words text-[15px] font-semibold leading-snug">{thread.selection}</h3>}
      <div className="mt-1.5 space-y-3" aria-live="polite">
        {thread.messages.map((m, i) =>
          m.role === "user" ? (
            <p key={i} className="break-words font-hand text-[18px] leading-[1.45]">
              {m.content}
            </p>
          ) : (
            <p key={i} className="whitespace-pre-wrap break-words text-[15px] leading-[1.65]">
              {m.content}
            </p>
          ),
        )}
        {thread.loading && <p className="animate-thinking text-[15px] text-soft">Writing…</p>}
        {thread.error && (
          <p className="text-[15px] text-red-700">
            {thread.error}{" "}
            <button onClick={() => actions.retry(thread)} className="font-medium underline underline-offset-4">
              Try again
            </button>
          </p>
        )}
      </div>
      {answers.length > 0 && !thread.loading && (
        <>
          <div className="mt-3">
            <WritingLine placeholder="Ask more about this" onSubmit={(q) => actions.ask(thread, q)} />
          </div>
          <div className="mt-2 flex gap-4 text-[13px] text-soft">
            {!detailed && (
              <button onClick={() => actions.explainMore(thread)} className="py-1 hover:text-ink">
                Explain more
              </button>
            )}
            <button onClick={copy} className="py-1 hover:text-ink">
              {copied ? "Copied" : "Copy"}
            </button>
            <button onClick={() => actions.remove(thread.id)} className="py-1 hover:text-ink">
              Erase
            </button>
          </div>
        </>
      )}
    </article>
  );
}
