import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import AnnotatedPage from "../components/AnnotatedPage.jsx";
import Header, { Crumb, OverflowMenu } from "../components/Header.jsx";
import { useThreads } from "../hooks/useThreads.js";
import { shrinkImage } from "../shrinkImage.js";
import { savedScan, saveScan, saveThreads } from "../storage.js";

const CONTEXT_LINES = 2; // lines sent around a highlight: enough context, few tokens
const button = "rounded-lg px-3 py-1.5 hover-shell";

function openCode({ code, language }) {
  saveThreads("scan", []); // new code starts with an empty margin
  saveScan({ code, language, id: Date.now() });
  window.location.hash = "/scan/code";
}

/** A loose sheet: paste code on it, or add a photo of the board. */
function NewSheet() {
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const file = useRef(null);

  async function readPhoto(image) {
    if (!image || photo) return;
    if (!image.type.startsWith("image/")) return setError("That isn't a photo. Choose a JPG or PNG.");
    setError("");
    setPhoto(URL.createObjectURL(image));
    try {
      openCode(await api.capture(await shrinkImage(image)));
    } catch (err) {
      setError(err.message);
      setPhoto(null);
    }
  }

  return (
    <div className="min-h-full">
      <Header path={<Crumb href="#/">Notebooks</Crumb>} />
      <main className="mx-auto max-w-[760px] px-6 pb-20 pt-12 sm:pt-16">
        <h1 className="text-[32px] font-medium leading-tight tracking-tight sm:text-[40px]">Copy code from the board</h1>
        <p className="mt-3 max-w-[52ch] text-[17px] leading-relaxed text-sky-soft">
          Add a photo and get code you can copy. Then highlight any line to have it explained in the margin.
        </p>
        <div
          onPaste={(e) => {
            const image = [...e.clipboardData.items].find((i) => i.type.startsWith("image/"));
            if (image) {
              e.preventDefault();
              readPhoto(image.getAsFile());
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            readPhoto(e.dataTransfer.files[0]);
          }}
          className={`mt-8 flex overflow-hidden rounded-xl border bg-paper text-ink shadow-[0_24px_50px_-26px_rgb(0_0_0/0.6)] transition-colors ${dragging ? "border-[#9aa2ad] bg-fill" : "border-white/70"}`}
        >
          <div className="w-8 shrink-0 border-r-2 border-brand sm:w-12" />
          {photo ? (
            <div className="flex-1 p-5">
              <img src={photo} alt="Your photo" className="max-h-72" />
              <p role="status" className="animate-thinking mt-4 text-[16px] text-soft/80">
                Copying the code from your photo
              </p>
            </div>
          ) : (
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
              rows={9}
              aria-label="Code"
              placeholder="Paste code or a screenshot here"
              className="min-w-0 flex-1 resize-y bg-transparent p-5 font-mono text-[14.5px] leading-7 outline-none placeholder:font-sans placeholder:text-[16px] placeholder:text-stone-500"
            />
          )}
        </div>
        {error && <p className="mt-3 text-[15px] text-danger">{error}</p>}
        {!photo && (
          <div className="mt-5 flex flex-wrap items-center gap-2 text-[15px]">
            {text.trim() ? (
              <button
                onClick={() => openCode({ code: text.replace(/\s+$/, ""), language: "text" })}
                className="btn-chrome rounded-md px-5 py-2.5 font-medium"
              >
                Use this code
              </button>
            ) : (
              <button
                onClick={() => file.current.click()}
                className="btn-chrome rounded-md px-5 py-2.5 font-medium"
              >
                Add a photo
              </button>
            )}
            {savedScan() && (
              <a href="#/scan/code" className="ghost-dark rounded-md px-4 py-2.5">
                Open my last code
              </a>
            )}
            <button onClick={async () => openCode(await api.sample())} className="ghost-dark rounded-md px-4 py-2.5">
              Try an example
            </button>
          </div>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => readPhoto(e.target.files[0])}
        />
      </main>
    </div>
  );
}

function CodePage({ scan }) {
  const [doc, setDoc] = useState(scan);
  const [draft, setDraft] = useState(null); // the code while it is being edited
  const [copied, setCopied] = useState(false);
  const threads = useThreads({ saveAs: "scan" });
  const lines = doc.code.split("\n");

  useEffect(() => saveScan(doc), [doc]);

  function describe(range) {
    const lineOf = (node) => Number((node.nodeType === 1 ? node : node.parentElement)?.closest("[data-line]")?.dataset.line ?? 0);
    const start = lineOf(range.startContainer);
    const end = Math.max(start, lineOf(range.endContainer));
    return {
      place: start === end ? `Line ${start + 1}` : `Lines ${start + 1}–${end + 1}`,
      context: lines.slice(Math.max(0, start - CONTEXT_LINES), end + CONTEXT_LINES + 1).join("\n"),
    };
  }

  async function copy() {
    await navigator.clipboard.writeText(doc.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="flex h-full flex-col">
      <Header
        path={
          <>
            <Crumb href="#/scan">New code</Crumb>
            <span className="truncate px-2 font-medium">Your code</span>
          </>
        }
      >
        {draft === null ? (
          <>
            {/* On phones, Edit and Copy fold into a ⋯ menu so the "Your code" title has room. */}
            <OverflowMenu
              label="Code actions"
              note={copied ? "Copied" : undefined}
              actions={[
                { label: "Edit code", onClick: () => setDraft(doc.code) },
                { label: copied ? "Copied" : "Copy code", onClick: copy },
              ]}
            />
            <button onClick={() => setDraft(doc.code)} className={`hidden sm:inline-flex ${button}`}>
              Edit
            </button>
            <button onClick={copy} className={`hidden sm:inline-flex ${button}`}>
              {copied ? "Copied" : "Copy"}
            </button>
          </>
        ) : (
          <button
            onClick={() => {
              setDoc((d) => ({ ...d, code: draft }));
              setDraft(null);
            }}
            className="btn-chrome rounded-md px-4 py-1.5 font-medium"
          >
            Save changes
          </button>
        )}
      </Header>
      <main className="min-h-0 flex-1">
        {draft !== null ? (
          <textarea
            autoFocus
            aria-label="Edit code"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            className="h-full w-full resize-none bg-paper px-6 py-8 font-mono text-[15px] leading-8 text-ink outline-none sm:px-16"
          />
        ) : (
          <AnnotatedPage
            threads={threads}
            describe={describe}
            lookAt={() => ({ selection: "This code", place: "", context: doc.code.slice(0, 3000) })}
            footer="AI can be wrong. Run the code to check."
          >
            <div data-view="page" className="overflow-x-auto py-8 font-mono text-[14px] leading-7 sm:text-[15px] sm:leading-8">
              {lines.map((line, i) => (
                <div key={i} className="flex">
                  <span className="w-8 shrink-0 select-none pr-2 text-right text-stone-400 sm:w-16 sm:pr-4">{i + 1}</span>
                  {/* On phones, wrap long lines so students see the whole code without horizontal scrolling. */}
                  <span data-line={i} className="whitespace-pre-wrap pr-4 sm:whitespace-pre sm:pr-8">
                    {line || " "}
                  </span>
                </div>
              ))}
            </div>
          </AnnotatedPage>
        )}
      </main>
    </div>
  );
}

/** Photo of the board -> code -> explanations in the margin. */
export default function ScanPage({ showCode }) {
  const scan = savedScan();
  return showCode && scan ? <CodePage key={scan.id} scan={scan} /> : <NewSheet />;
}
