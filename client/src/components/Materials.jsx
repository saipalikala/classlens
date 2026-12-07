import { useRef, useState } from "react";
import { api } from "../api.js";

/** Teacher side: upload, paste, preview and delete class material. */
export default function Materials({ code, secret, materials, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState({ title: "", text: "" });
  const [confirming, setConfirming] = useState(null);
  const inputRef = useRef(null);

  async function run(action) {
    setBusy(true);
    setError("");
    try {
      await action();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
      onChange();
    }
  }

  async function addText(e) {
    e.preventDefault();
    if (await run(() => api.addText(code, secret, draft.title, draft.text))) {
      setDraft({ title: "", text: "" });
      setWriting(false);
    }
  }

  function addFiles(e) {
    const files = [...e.target.files];
    e.target.value = ""; // lets the same file be picked again
    if (files.length === 0) return;
    run(async () => {
      for (const file of files) await api.addFile(code, secret, file);
    });
  }

  const button = "rounded-full border border-stone-200 bg-white px-4 py-1.5 text-[14px] text-stone-700 hover:border-stone-400 disabled:opacity-50";
  const field = "w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-[14px] leading-relaxed focus:border-stone-400 focus:outline-none";

  return (
    <section className="min-w-0">
      <h2 className="text-[17px] font-semibold text-ink">Class material</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => inputRef.current.click()} className={button}>
          {busy ? "Saving…" : "Upload files"}
        </button>
        <button disabled={busy} onClick={() => setWriting((v) => !v)} className={button}>
          {writing ? "Cancel" : "Paste notes"}
        </button>
        <input ref={inputRef} type="file" multiple accept=".pdf,.docx,.txt,.md" className="hidden" onChange={addFiles} />
      </div>
      <p className="mt-2 text-[12.5px] text-stone-500">PDF, Word, .txt or .md, up to 20 MB. Save slides as a PDF first.</p>
      {error && <p className="mt-2 text-[13.5px] text-red-600">{error}</p>}

      {writing && (
        <form onSubmit={addText} className="mt-4 space-y-2">
          <input
            aria-label="Title"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="Title"
            maxLength={120}
            className={field}
          />
          <textarea
            aria-label="Notes"
            value={draft.text}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            placeholder="Paste your notes. Leave an empty line between paragraphs."
            rows={8}
            className={field}
          />
          <button
            disabled={busy || !draft.text.trim()}
            className="rounded-full bg-ink px-4 py-1.5 text-[14px] font-medium text-white disabled:bg-stone-200 disabled:text-stone-500"
          >
            Add notes
          </button>
        </form>
      )}

      <ul className="mt-5 divide-y divide-stone-200 border-y border-stone-200">
        {materials.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 py-3 text-[14.5px]">
            <a href={`#/class/${code}/${m.id}/preview`} className="truncate hover:underline hover:underline-offset-4">
              {m.title}
            </a>
            {confirming === m.id ? (
              <span className="flex shrink-0 gap-3 text-[13px]">
                <button
                  onClick={() => {
                    setConfirming(null);
                    run(() => api.removeMaterial(code, secret, m.id));
                  }}
                  className="text-red-600"
                >
                  Delete with its questions
                </button>
                <button onClick={() => setConfirming(null)} className="text-stone-500">
                  Keep
                </button>
              </span>
            ) : (
              <button
                onClick={() => setConfirming(m.id)}
                aria-label={`Delete ${m.title}`}
                className="shrink-0 text-[13px] text-stone-500 hover:text-red-600"
              >
                Delete
              </button>
            )}
          </li>
        ))}
        {materials.length === 0 && <li className="py-3 text-[14px] text-stone-500">Nothing here yet. Add your first notes.</li>}
      </ul>
    </section>
  );
}
