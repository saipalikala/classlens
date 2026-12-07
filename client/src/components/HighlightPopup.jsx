import { useEffect, useRef, useState } from "react";
import { SparkIcon } from "./Icons.jsx";

/**
 * Watches for selected text inside `containerRef` and offers to explain it.
 * `describe(range, text)` returns what to save with the highlight (context, place, ...).
 */
export default function HighlightPopup({ containerRef, describe, onExplain }) {
  const [popup, setPopup] = useState(null);
  const describeRef = useRef(describe);
  describeRef.current = describe;

  useEffect(() => {
    let timer;
    let touching = false;

    function check() {
      const sel = window.getSelection();
      const text = sel?.toString().trim();
      if (!text || !sel.rangeCount) return setPopup(null);
      const range = sel.getRangeAt(0);
      if (!containerRef.current?.contains(range.commonAncestorContainer)) return;
      const rect = range.getBoundingClientRect();
      // Keep the popup on screen, even for highlights near an edge.
      const x = Math.min(Math.max(rect.left + rect.width / 2, 110), window.innerWidth - 110);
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
    const hide = () => setPopup(null);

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

  function explain(mode) {
    onExplain({ ...popup.highlight, mode });
    setPopup(null);
    window.getSelection()?.removeAllRanges();
  }

  return (
    <div data-popup style={{ left: popup.x, top: popup.y }} className="fixed z-50 -translate-x-1/2">
      <div className="animate-pop-in flex items-center gap-0.5 whitespace-nowrap rounded-full bg-ink p-1 text-[13px] text-white shadow-lg shadow-black/10">
        <button onClick={() => explain("quick")} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 hover:bg-white/10">
          <SparkIcon width={14} height={14} className="text-brand" /> Explain
        </button>
        <button onClick={() => explain("deep")} className="rounded-full px-3 py-1.5 text-white/70 hover:bg-white/10 hover:text-white">
          Go deeper
        </button>
      </div>
    </div>
  );
}
