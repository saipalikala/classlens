import { useEffect, useRef, useState } from "react";

const isWord = (char) => /[\p{L}\p{M}\p{N}_]/u.test(char ?? "");

/** Dragging rarely stops exactly between words, so "ecursio" becomes "recursion". */
function wholeWords(range) {
  const { startContainer: first, endContainer: last } = range;
  let { startOffset: start, endOffset: end } = range;
  if (first.nodeType === 3 && isWord(first.data[start])) {
    while (start > 0 && isWord(first.data[start - 1])) start--;
    range.setStart(first, start);
  }
  if (last.nodeType === 3 && isWord(last.data[end - 1])) {
    while (end < last.data.length && isWord(last.data[end])) end++;
    range.setEnd(last, end);
  }
}

/**
 * Watches for selected text inside `containerRef` and offers to explain it.
 * `describe(range, text)` returns what to save with the highlight (context, place, ...).
 */
export default function HighlightPopup({ containerRef, describe, onExplain, onAsk }) {
  const [popup, setPopup] = useState(null);
  const describeRef = useRef(describe);
  describeRef.current = describe;

  useEffect(() => {
    let timer;
    let touching = false;

    function check() {
      const sel = window.getSelection();
      if (!sel?.toString().trim() || !sel.rangeCount) return setPopup(null);
      const range = sel.getRangeAt(0);
      if (!containerRef.current?.contains(range.commonAncestorContainer)) return;
      if (!touching) wholeWords(range);
      const text = sel.toString().trim();
      const rect = range.getBoundingClientRect();
      // Keep the popup on screen, even for highlights near an edge.
      const x = Math.min(Math.max(rect.left + rect.width / 2, 120), window.innerWidth - 120);
      const y = Math.min(rect.bottom + 10, window.innerHeight - 56);
      setPopup({ x, y, highlight: { selection: text, ...describeRef.current(range, text) } });
    }

    const onDown = (e) => {
      touching = e.pointerType === "touch";
      if (!e.target.closest?.("[data-popup]")) setPopup(null);
    };
    const onUp = (e) => {
      if (!e.target.closest?.("[data-popup]")) setTimeout(check);
    };
    // Phones select text with a long press and drag handles, which never fires "mouseup".
    const onSelectionChange = () => {
      if (!touching) return;
      clearTimeout(timer);
      timer = setTimeout(check, 350);
    };
    // Out of the way while scrolling, then back if the text is still selected.
    const hide = () => {
      setPopup(null);
      clearTimeout(timer);
      if (!window.getSelection()?.isCollapsed) timer = setTimeout(check, 250);
    };

    document.addEventListener("pointerdown", onDown);
    document.addEventListener("mouseup", onUp);
    document.addEventListener("selectionchange", onSelectionChange);
    window.addEventListener("scroll", hide, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("selectionchange", onSelectionChange);
      window.removeEventListener("scroll", hide, true);
    };
  }, [containerRef]);

  if (!popup) return null;

  function choose(action) {
    action(popup.highlight);
    setPopup(null);
    window.getSelection()?.removeAllRanges();
  }

  const button = "px-4 py-2.5 hover:bg-white/15";

  return (
    <div data-popup style={{ left: popup.x, top: popup.y }} className="fixed z-30 -translate-x-1/2">
      <div className="animate-pop-in flex whitespace-nowrap overflow-hidden rounded-lg bg-ink text-[14.5px] font-medium text-white shadow-lg shadow-black/15">
        <button onClick={() => choose(onExplain)} className={button}>
          Explain
        </button>
        <button onClick={() => choose(onAsk)} className={button}>
          Ask a question
        </button>
      </div>
    </div>
  );
}
