import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { anchorAt, blocksIn, toAnchor, topOf, toRange } from "../anchors.js";
import HighlightPopup from "./HighlightPopup.jsx";
import { XIcon } from "./Icons.jsx";
import MarginNote, { WritingLine } from "./MarginNote.jsx";

const GAP = 22; // space between two notes
const DRAFT = "draft";

function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setWide(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return wide;
}

/**
 * Puts every note next to the line it is about. When notes are too close together they move apart,
 * but the open one always stays exactly at its line.
 * @param {{ id, want: number, height: number }[]} notes
 */
function spread(notes, openId) {
  const sorted = [...notes].sort((a, b) => a.want - b.want);
  const tops = {};
  const pushDown = (from, start) => {
    let free = start;
    for (const n of sorted.slice(from)) {
      tops[n.id] = Math.max(n.want, free);
      free = tops[n.id] + n.height + GAP;
    }
  };
  const open = sorted.findIndex((n) => n.id === openId);
  if (open === -1) pushDown(0, 0);
  else {
    pushDown(open, 0);
    let limit = sorted[open].want;
    for (const n of sorted.slice(0, open).reverse()) {
      tops[n.id] = Math.min(n.want, limit - n.height - GAP);
      limit = tops[n.id];
    }
    if (limit < 0) pushDown(0, 0); // no room above
  }
  return tops;
}

/**
 * A page you can write on: highlight something and its explanation appears in the margin, next to that line.
 * @param {string} view      which of several documents is showing; its element has data-view={view}
 * @param {Function} describe (range, text) => { place, context }
 * @param {Function} lookAt   () => { selection, place, context } for what is on screen
 */
export default function AnnotatedPage({
  threads: { threads, remove, ...rest },
  view = "page",
  describe,
  lookAt,
  footer,
  children,
}) {
  const scroller = useRef(null);
  const canvas = useRef(null);
  const page = useRef(null);
  const noteElements = useRef(new Map());
  const ranges = useRef(new Map());
  const placed = useRef(new Set()); // notes that already have their spot
  const scrollOf = useRef({}); // where the reader was in each view
  const [openId, setOpenId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [layout, setLayout] = useState({ tops: {}, height: 0 });
  const wide = useWide();

  const notes = threads.filter((t) => (t.anchor?.view ?? view) === view);
  const items = draft ? [...notes, { ...draft, id: DRAFT }] : notes;
  const root = useCallback(() => page.current?.querySelector(`[data-view="${view}"]`) ?? page.current, [view]);

  const latest = useRef();
  latest.current = { items, openId, wide, tops: layout.tops };

  const arrange = useCallback(() => {
    if (!canvas.current) return;
    const { items, openId, wide } = latest.current;
    const blocks = blocksIn(root());

    // Paint the highlights
    ranges.current = new Map(items.map((t) => [t.id, toRange(t, blocks)]).filter(([, range]) => range));
    if (window.CSS?.highlights) {
      const paint = (name, keep) =>
        CSS.highlights.set(name, new Highlight(...[...ranges.current].filter(keep).map(([, r]) => r)));
      paint("note", ([id]) => id !== openId);
      paint("note-open", ([id]) => id === openId);
    }

    // Place the notes
    const measured = items.map((t) => ({
      id: t.id,
      // The highlight itself is the best guide; text wraps differently on every screen.
      want: ranges.current.has(t.id)
        ? ranges.current.get(t.id).getBoundingClientRect().top - canvas.current.getBoundingClientRect().top
        : topOf(t.anchor, blocks, canvas.current),
      height: wide ? (noteElements.current.get(t.id)?.offsetHeight ?? 0) : 8,
    }));
    const tops = spread(measured, openId);
    const height = Math.max(0, ...measured.map((n) => tops[n.id] + n.height)) + 160;
    setLayout((old) => (JSON.stringify(old) === JSON.stringify({ tops, height }) ? old : { tops, height }));
  }, [root]);

  useLayoutEffect(arrange); // after every render; cheap, and stops as soon as nothing moves

  // Only notes that are already there glide. A new one must appear in place: gliding in from the top
  // would make the browser scroll up to follow the cursor.
  useEffect(() => {
    placed.current = new Set(Object.keys(layout.tops));
  }, [layout]);

  // Also when the page changes by itself: a PDF page gets drawn, the window is resized, a note grows.
  const observer = useRef(null);
  useEffect(() => {
    let frame;
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(arrange);
    };
    observer.current = new ResizeObserver(soon);
    observer.current.observe(page.current);
    noteElements.current.forEach((el) => observer.current.observe(el));
    const changes = new MutationObserver(soon);
    changes.observe(page.current, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.current.disconnect();
      changes.disconnect();
      window.CSS?.highlights?.delete("note");
      window.CSS?.highlights?.delete("note-open");
    };
  }, [arrange]);

  // Return to the same spot when switching between notes and study guide.
  useLayoutEffect(() => {
    const el = scroller.current;
    el.scrollTop = scrollOf.current[view] ?? 0;
    return () => {
      scrollOf.current[view] = el.scrollTop;
    };
  }, [view]);

  // On a phone the note covers the lower half, so bring its line into the part that is still visible.
  useEffect(() => {
    if (wide || openId === null) return;
    const top = latest.current.tops?.[openId];
    const el = scroller.current;
    if (top !== undefined && (top < el.scrollTop + 20 || top > el.scrollTop + el.clientHeight - 80)) {
      el.scrollTo({ top: Math.max(top - el.clientHeight / 3, 0), behavior: "smooth" });
    }
  }, [openId, wide]);

  const noteRef = (id) => (el) => {
    const old = noteElements.current.get(id);
    if (old && old !== el) observer.current?.unobserve(old);
    if (el) {
      noteElements.current.set(id, el);
      observer.current?.observe(el);
    } else noteElements.current.delete(id);
  };

  const actions = {
    ...rest,
    remove(id) {
      remove(id);
      setOpenId(null);
    },
  };

  function open(id) {
    setDraft(null);
    setOpenId(id);
  }

  function write(where) {
    setDraft(where);
    setOpenId(DRAFT);
  }

  const writeAt = (clientY) => write({ ...lookAt(scroller.current), anchor: anchorAt(clientY, root(), view), general: true });

  function writeHere() {
    const box = scroller.current.getBoundingClientRect();
    writeAt(box.top + box.height * 0.3);
  }

  // A click on highlighted text opens its note; a click anywhere else closes the open one.
  function onPageClick(e) {
    if (!window.getSelection().isCollapsed) return;
    const hit = [...ranges.current].find(([, range]) =>
      [...range.getClientRects()].some(
        (r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom,
      ),
    );
    if (hit) open(hit[0]);
    else if (openId !== DRAFT) setOpenId(null);
  }

  const draftNote = draft && (
    <div className="animate-pop-in">
      {!draft.general && (
        <h3 className="mb-1 line-clamp-3 break-words text-[15px] font-semibold leading-snug">{draft.selection}</h3>
      )}
      <WritingLine
        autoFocus
        placeholder="Write your question"
        onSubmit={(question) => open(actions.start({ ...draft, question }))}
        onCancel={() => open(null)}
      />
      <button onClick={() => open(null)} className="mt-2 text-[13px] text-soft hover:text-ink">
        Cancel
      </button>
    </div>
  );
  const note = (t) =>
    t.id === DRAFT ? draftNote : <MarginNote thread={t} open={t.id === openId} onOpen={() => open(t.id)} actions={actions} />;
  const opened = items.find((t) => t.id === openId);

  return (
    <div className="relative flex h-full flex-col">
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-paper text-ink lg:[scrollbar-gutter:stable]">
        <div ref={canvas} className="relative flex" style={{ minHeight: wide ? `max(100%, ${layout.height}px)` : "100%" }}>
          <div ref={page} onClick={onPageClick} className="code-view min-w-0 flex-1">
            {children}
          </div>

          {/* The margin */}
          <div
            onClick={(e) => wide && e.target === e.currentTarget && writeAt(e.clientY)}
            title={wide ? "Click to write a question here" : undefined}
            className="relative flex w-6 shrink-0 flex-col justify-end border-l-2 border-brand lg:w-[380px] lg:cursor-text"
          >
            {wide && items.length === 0 && (
              <div className="pointer-events-none absolute inset-x-0 top-0 px-7 pt-14">
                <p className="font-hand text-[23px] leading-snug">
                  Highlight what you don't understand. The explanation appears here, next to that line.
                </p>
                <p className="mt-4 text-[15px] leading-relaxed text-soft">
                  You can also click anywhere in this margin to write a question.
                </p>
              </div>
            )}
            {items.map((t) =>
              wide ? (
                <div
                  key={t.id}
                  ref={noteRef(t.id)}
                  style={{ top: layout.tops[t.id] ?? 0 }}
                  className={`absolute inset-x-0 cursor-auto bg-white py-0.5 pl-7 pr-6 ${placed.current.has(String(t.id)) ? "transition-[top] duration-200" : ""} ${t.id === openId ? "z-10" : ""}`}
                >
                  {/* Ties the note to its line */}
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-[11px] h-[2px] bg-brand transition-[width] ${t.id === openId ? "w-5" : "w-2.5"}`}
                  />
                  {note(t)}
                </div>
              ) : (
                <button
                  key={t.id}
                  onClick={() => open(t.id)}
                  aria-label={`Open note: ${t.selection}`}
                  style={{ top: layout.tops[t.id] ?? 0 }}
                  className="absolute -left-2.5 flex h-8 w-9 items-start justify-center pt-1"
                >
                  <span className={`h-3.5 w-3.5 rounded-full border-2 border-white ${t.id === openId ? "bg-ink" : "bg-brand"}`} />
                </button>
              ),
            )}
            {wide && openId !== DRAFT && (
              <div className="pointer-events-none sticky bottom-0 bg-gradient-to-t from-paper from-75% to-transparent pb-4 pl-7 pr-6 pt-10">
                {openId === null && (
                  <button
                    onClick={writeHere}
                    className="pointer-events-auto w-full border-b border-stone-400 pb-1 text-left font-hand text-[18px] text-stone-600 hover:border-ink hover:text-ink"
                  >
                    Write a question
                  </button>
                )}
                <p className="mt-2 text-[12.5px] leading-snug text-soft">{footer}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {!wide &&
        (opened ? (
          <div className="relative max-h-[55%] shrink-0 overflow-y-auto border-t-2 border-brand bg-white px-5 pb-5 pt-4">
            <button
              onClick={() => open(null)}
              aria-label="Close note"
              className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center"
            >
              <XIcon />
            </button>
            <div className="pr-8">{note(opened)}</div>
          </div>
        ) : (
          <div className="shrink-0 border-t border-line px-5 pb-3 pt-2">
            <button
              onClick={writeHere}
              className="w-full border-b border-stone-400 pb-1 text-left font-hand text-[18px] text-stone-600"
            >
              Highlight a word, or write a question
            </button>
            <p className="mt-1.5 text-[12px] leading-snug text-soft">{footer}</p>
          </div>
        ))}

      <HighlightPopup
        containerRef={page}
        describe={(range, text) => ({ ...describe(range, text), anchor: toAnchor(range, root(), view) })}
        onExplain={(highlight) => open(actions.start(highlight))}
        onAsk={write}
      />
    </div>
  );
}
