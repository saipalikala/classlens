import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import AnnotatedPage from "../components/AnnotatedPage.jsx";
import Header, { Crumb, NoteMenu } from "../components/Header.jsx";
import StudyGuide from "../components/StudyGuide.jsx";
import { useThreads } from "../hooks/useThreads.js";
import { useAuth } from "../auth.jsx";
import { describeText, readScreen } from "../reading.js";
import { rememberOpened, studentId, teacherKey } from "../storage.js";

// The PDF reader is big, so it only downloads when someone opens a PDF.
const PdfViewer = lazy(() => import("../components/PdfViewer.jsx"));

const Opening = () => <p className="animate-thinking py-[30vh] text-center text-soft">Opening your notes</p>;

const VIEWS = [
  ["notes", "Notes"],
  ["guide", "Study guide"],
];

/** A student reads class material; questions and answers go in the margin. */
export default function ReaderPage({ code, id, room, preview }) {
  const [material, setMaterial] = useState(null);
  const [error, setError] = useState("");
  const [view, setView] = useState("notes");
  // Opened from the dashboard = teacher's preview, not counted. Opened as a student = counted,
  // even in the teacher's own browser.
  const { user } = useAuth();
  const isTeacher = Boolean(preview);
  const secret = isTeacher ? teacherKey(code) : undefined; // missing on other devices: then the session proves it
  const threads = useThreads({
    secret,
    saveAs: isTeacher ? undefined : `${code}/${id}`,
    account: user && !isTeacher ? { code, id } : undefined, // signed in: the account keeps the notes
    extra: { classCode: code, materialId: id, ...(!isTeacher && { studentId: studentId() }) },
  });

  useEffect(() => {
    api.getMaterial(code, id).then(
      (m) => {
        if (!isTeacher) rememberOpened(code, m.id, m.title);
        setMaterial(m);
      },
      (e) => setError(e.message),
    );
  }, [code, id, isTeacher]);

  const paragraphs = useMemo(() => material?.text?.split(/\n\s*\n/).filter((p) => p.trim()) ?? [], [material]);
  const back = isTeacher ? { href: `#/teach/${code}`, label: "Dashboard" } : { href: `#/class/${code}`, label: room.name };

  function lookAt(container) {
    const { place, context } = readScreen(container);
    return { selection: place.startsWith("Page") ? place : material.title, place, context };
  }

  return (
    <div className="flex h-full flex-col">
      <Header
        path={
          <>
            <Crumb href={back.href}>{back.label}</Crumb>
            {material &&
              (room ? (
                <NoteMenu title={material.title} notes={room.materials} code={code} />
              ) : (
                <span className="truncate font-medium">{material.title}</span>
              ))}
          </>
        }
      >
        {VIEWS.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setView(key)}
            aria-pressed={view === key}
            className={`whitespace-nowrap px-1.5 py-1.5 sm:px-2.5 ${view === key ? "font-medium" : "text-soft hover:text-ink"}`}
          >
            <span className={view === key ? "marker" : ""}>
              {key === "guide" ? (
                <>
                  <span className="max-sm:hidden">Study </span>
                  <span className="sm:hidden">Guide</span>
                  <span className="max-sm:hidden">guide</span>
                </>
              ) : (
                label
              )}
            </span>
          </button>
        ))}
      </Header>

      {error ? (
        <main className="px-6 pt-[22vh] text-center">
          <p className="text-[18px]">{error}</p>
          <a href={back.href} className="mt-5 inline-block rounded-md bg-ink px-5 py-2.5 text-[15px] text-white hover:bg-black">
            Back to {back.label}
          </a>
        </main>
      ) : !material ? (
        <Opening />
      ) : (
        <main className="min-h-0 flex-1">
          <AnnotatedPage
            threads={threads}
            view={view}
            describe={describeText}
            lookAt={lookAt}
            footer={
              isTeacher
                ? "This is your preview. Questions here don't count on your dashboard."
                : "Your teacher sees your questions with your name. AI can be wrong."
            }
          >
            {view === "guide" && (
              <div data-view="guide" className="px-5 py-10 sm:px-10">
                <StudyGuide
                  code={code}
                  id={id}
                  secret={secret}
                  teacher={isTeacher}
                  guide={material.guide}
                  onGuide={(guide) => setMaterial((m) => ({ ...m, guide }))}
                />
              </div>
            )}
            {/* Hidden, not removed, so a PDF doesn't have to load again. */}
            <div
              data-view="notes"
              className={`${view === "notes" ? "" : "hidden"} ${material.kind === "pdf" ? "px-3 py-5 sm:px-8" : "px-5 py-12 sm:px-12"}`}
            >
              {material.kind === "text" ? (
                <article className="mx-auto max-w-[66ch] text-[17.5px] leading-[1.85]">
                  <h1 className="mb-8 text-[30px] font-medium leading-tight tracking-tight">{material.title}</h1>
                  {paragraphs.map((p, i) => (
                    <p key={i} data-block data-place={`Paragraph ${i + 1}`} className="mb-6 whitespace-pre-wrap break-words">
                      {p}
                    </p>
                  ))}
                </article>
              ) : (
                <Suspense fallback={<Opening />}>
                  <PdfViewer url={api.materialFileUrl(code, id)} />
                </Suspense>
              )}
            </div>
          </AnnotatedPage>
        </main>
      )}
    </div>
  );
}
