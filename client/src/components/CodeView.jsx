import { useEffect, useRef, useState } from "react";
import { SparkIcon } from "./Icons.jsx";

const CONTEXT_LINES = 2; // lines sent around the highlight: enough context, few tokens

/**
 * Shows the captured code. Highlighting any part opens a small popup
 * with "Explain" (cheap, quick) and "Go deeper" (stronger model).
 */
export default function CodeView({ code, language, onCodeChange, onExplain, activeLines, threadLines, onReset }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(code);
  const [popup, setPopup] = useState(null);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef(null);
  const lines = code.split("\n");

  useEffect(() => setDraft(code), [code]);

  // Hide the popup when the user clicks elsewhere or scrolls.
  useEffect(() => {
    const hide = (e) => {
      if (!e.target.closest?.("[data-popup]")) setPopup(null);
    };
    const hideOnScroll = () => setPopup(null);
    document.addEventListener("mousedown", hide);
    window.addEventListener("scroll", hideOnScroll, true);
    return () => {
      document.removeEventListener("mousedown", hide);
      window.removeEventListener("scroll", hideOnScroll, true);
    };
  }, []);

  function handleMouseUp() {
    const sel = window.getSelection();
    const text = sel?.toString() ?? "";
    if (!sel || sel.rangeCount === 0 || !text.trim()) return;
    const range = sel.getRangeAt(0);
    if (!containerRef.current?.contains(range.commonAncestorContainer)) return;

    const lineOf = (node) => {
      const el = (node.nodeType === 1 ? node : node.parentElement)?.closest("[data-line]");
      return el ? Number(el.dataset.line) : 0;
    };
    const start = lineOf(range.startContainer);
    const end = lineOf(range.endContainer);
    const context = lines
      .slice(Math.max(0, start - CONTEXT_LINES), Math.min(lines.length, end + CONTEXT_LINES + 1))
      .join("\n");

    const rect = range.getBoundingClientRect();
    setPopup({ text: text.trim(), context, lines: [start, end], x: rect.left + rect.width / 2, y: rect.bottom + 10 });
  }

  function explain(mode) {
    onExplain({ selection: popup.text, context: popup.context, lines: popup.lines, mode });
    setPopup(null);
    window.getSelection()?.removeAllRanges();
  }

  async function copy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const isActive = (i) => activeLines && i >= activeLines[0] && i <= activeLines[1];
  const toolBtn = "rounded-full px-3 py-1 text-[13px] text-stone-500 transition hover:bg-stone-100 hover:text-ink";

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white">
      <div className="flex items-center justify-between px-4 py-2.5">
        <div className="flex items-center gap-3 text-[13px]">
          <span className="font-mono text-stone-400">{language || "code"}</span>
          {!editing && <span className="hidden text-stone-400 sm:inline">Highlight anything you don't understand</span>}
        </div>
        <div className="flex gap-0.5">
          {editing ? (
            <button
              onClick={() => {
                onCodeChange(draft);
                setEditing(false);
              }}
              className="rounded-full bg-ink px-3.5 py-1 text-[13px] font-medium text-white hover:bg-stone-800"
            >
              Done
            </button>
          ) : (
            <>
              <button onClick={() => setEditing(true)} className={toolBtn}>
                Edit
              </button>
              <button onClick={copy} className={toolBtn}>
                {copied ? "Copied" : "Copy"}
              </button>
              <button onClick={onReset} className={toolBtn}>
                New
              </button>
            </>
          )}
        </div>
      </div>
      <div className="h-px bg-stone-100" />

      {editing ? (
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          spellCheck={false}
          className="flex-1 resize-none p-5 font-mono text-[13.5px] leading-7 text-ink focus:outline-none"
        />
      ) : (
        <div ref={containerRef} onMouseUp={handleMouseUp} className="code-view flex-1 overflow-auto py-4 font-mono text-[13.5px] leading-7">
          {lines.map((line, i) => (
            <div
              key={i}
              data-line={i}
              className={`flex pr-5 transition-colors duration-150 ${
                isActive(i) ? "bg-brand-soft" : threadLines.has(i) ? "bg-brand-soft/45" : ""
              }`}
            >
              <span
                className={`w-12 shrink-0 select-none pr-4 text-right ${threadLines.has(i) ? "text-brand-ink" : "text-stone-300"}`}
              >
                {i + 1}
              </span>
              <span className="whitespace-pre text-stone-800">{line || " "}</span>
            </div>
          ))}
        </div>
      )}

      {popup && (
        <div
          data-popup
          style={{ left: popup.x, top: popup.y }}
          className="animate-pop-in fixed z-50 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-ink p-1 text-[13px] text-white shadow-lg shadow-black/10"
        >
          <button onClick={() => explain("quick")} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 hover:bg-white/10">
            <SparkIcon width={14} height={14} className="text-brand" /> Explain
          </button>
          <button onClick={() => explain("deep")} className="rounded-full px-3 py-1.5 text-white/70 hover:bg-white/10 hover:text-white">
            Go deeper
          </button>
        </div>
      )}
    </div>
  );
}
