import { useEffect, useRef, useState } from "react";
import HighlightPopup from "./HighlightPopup.jsx";

const CONTEXT_LINES = 2; // lines sent around the highlight: enough context, few tokens

/**
 * Shows the captured code. Highlighting any part opens a small popup
 * with "Explain" (cheap, quick) and "Go deeper" (stronger model).
 */
export default function CodeView({ code, language, onCodeChange, onExplain, activeLines, threadLines, onReset }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(code);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef(null);
  const lines = code.split("\n");

  useEffect(() => setDraft(code), [code]);

  // Which lines were highlighted, plus a little context around them.
  function describe(range) {
    const lineOf = (node) => {
      const el = (node.nodeType === 1 ? node : node.parentElement)?.closest("[data-line]");
      return el ? Number(el.dataset.line) : 0;
    };
    const start = lineOf(range.startContainer);
    const end = Math.max(start, lineOf(range.endContainer));
    return {
      lines: [start, end],
      place: start === end ? `Line ${start + 1}` : `Lines ${start + 1}–${end + 1}`,
      context: lines.slice(Math.max(0, start - CONTEXT_LINES), end + CONTEXT_LINES + 1).join("\n"),
    };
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
        <div ref={containerRef} className="code-view flex-1 overflow-auto py-4 font-mono text-[13.5px] leading-7">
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

      <HighlightPopup containerRef={containerRef} describe={describe} onExplain={onExplain} />
    </div>
  );
}
