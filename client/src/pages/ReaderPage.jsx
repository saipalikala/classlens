import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { studentId, studentName, teacherKey } from "../storage.js";
import HighlightPopup from "../components/HighlightPopup.jsx";
import StudyGuide from "../components/StudyGuide.jsx";
import Workspace from "../components/Workspace.jsx";
import { useThreads } from "../hooks/useThreads.js";

// The PDF reader is big, so it only downloads when someone opens a PDF.
const PdfViewer = lazy(() => import("../components/PdfViewer.jsx"));

const CONTEXT_CHARS = 400; // text sent from before and after the highlight

const blockOf = (node) => (node.nodeType === 1 ? node : node.parentElement)?.closest("[data-block]");

// PDF text comes in many small pieces, so join them with spaces.
function textOf(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const parts = [];
  while (walker.nextNode()) parts.push(walker.currentNode.data);
  return parts.join(" ").replace(/\s+/g, " ");
}

/** Where the highlight is, and the text around it. */
function describe(range, text) {
  const first = blockOf(range.startContainer);
  const last = blockOf(range.endContainer) ?? first;
  if (!first) return { context: text, place: "" };

  const before = document.createRange();
  before.setStart(first, 0);
  before.setEnd(range.startContainer, range.startOffset);
  const after = document.createRange();
  after.setStart(range.endContainer, range.endOffset);
  after.setEnd(last, last.childNodes.length);

  // Short paragraphs say little on their own, so include the neighbours too.
  const neighbour = (el) => (el?.matches("[data-block]") ? textOf(el) : "");
  const left = `${neighbour(first.previousElementSibling)} ${textOf(before.cloneContents())}`.slice(-CONTEXT_CHARS);
  const right = `${textOf(after.cloneContents())} ${neighbour(last.nextElementSibling)}`.slice(0, CONTEXT_CHARS);
  return { place: first.dataset.place, context: `${left} ${text.slice(0, 600)} ${right}`.trim() };
}

/** A student reads class material and highlights what they don't understand. */
export default function ReaderPage({ code, id, preview }) {
  const [material, setMaterial] = useState(null);
  const [error, setError] = useState("");
  const [view, setView] = useState("notes");
  const containerRef = useRef(null);
  // Opened from the dashboard = teacher's preview, not counted. Opened from the Class tab = student,
  // even in the teacher's own browser.
  const secret = preview ? teacherKey(code) : undefined;
  const isTeacher = Boolean(secret);
  const threads = useThreads({
    secret,
    // Teachers previewing their own notes are not counted as students.
    extra: { classCode: code, materialId: id, ...(!isTeacher && { studentId: studentId() }) },
  });

  useEffect(() => {
    api.getMaterial(code, id).then(setMaterial, (e) => setError(e.message));
  }, [code, id]);

  const paragraphs = useMemo(() => material?.text?.split(/\n\s*\n/).filter((p) => p.trim()) ?? [], [material]);
  const back = isTeacher ? `#/teach/${code}` : `#/class/${code}`;

  if (error) {
    return (
      <main className="px-6 pt-24 text-center text-[15px] text-stone-600">
        <p>{error}</p>
        <a href={back} className="mt-4 inline-block underline underline-offset-4">
          Back to the class
        </a>
      </main>
    );
  }

  return (
    <Workspace
      threads={threads}
      hint="any word or sentence."
      note={
        isTeacher
          ? "Teacher preview: what you ask here isn't counted on your dashboard. To try it as a student, join from the Class tab."
          : `${studentName(code)}, your teacher sees what you highlight and ask here, with your name.`
      }
    >
      <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="flex items-center gap-3 border-b border-stone-100 px-4 py-2.5 text-[13px]">
          <a href={back} className="shrink-0 text-stone-500 hover:text-ink">
            ← Back
          </a>
          <h1 className="min-w-0 flex-1 truncate font-medium text-ink">{material?.title}</h1>
          <div className="flex shrink-0 rounded-full bg-stone-100 p-0.5">
            {[
              ["notes", "Notes"],
              ["guide", "Study guide"],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setView(key)}
                aria-pressed={view === key}
                className={`rounded-full px-3 py-1 ${view === key ? "bg-white text-ink shadow-sm" : "text-stone-600 hover:text-ink"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div ref={containerRef} className="code-view flex min-h-0 flex-1 flex-col">
          {material && view === "guide" && (
            <div className="flex-1 overflow-auto px-5 py-8 sm:px-10">
              <StudyGuide
                code={code}
                id={id}
                secret={secret}
                guide={material.guide}
                onGuide={(guide) => setMaterial((m) => ({ ...m, guide }))}
                onExplain={threads.start}
              />
            </div>
          )}
          {/* Hidden, not removed, so students return to the same spot in the notes. */}
          <div
            className={`flex-1 overflow-auto ${view === "notes" ? "" : "hidden"} ${
              material?.kind === "pdf" ? "bg-stone-100 p-3 sm:p-5" : "px-5 py-8 sm:px-10"
            }`}
          >
            {!material && <p className="py-16 text-center text-[14px] text-stone-500">Loading…</p>}
            {material?.kind === "text" && (
              <article className="mx-auto max-w-[68ch] text-[16.5px] leading-[1.75] text-stone-800">
                {paragraphs.map((p, i) => (
                  <p key={i} data-block data-place={`Paragraph ${i + 1}`} className="mb-5 whitespace-pre-wrap break-words">
                    {p}
                  </p>
                ))}
              </article>
            )}
            {material?.kind === "pdf" && (
              <Suspense fallback={<p className="py-16 text-center text-[14px] text-stone-600">Loading the reader…</p>}>
                <PdfViewer url={api.materialFileUrl(code, id)} />
              </Suspense>
            )}
          </div>
        </div>
        <HighlightPopup containerRef={containerRef} describe={describe} onExplain={threads.start} />
      </div>
    </Workspace>
  );
}
