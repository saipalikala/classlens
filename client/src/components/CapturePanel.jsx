import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { shrinkImage } from "../shrinkImage.js";
import RotatingWord from "./RotatingWord.jsx";
import { ArrowUpIcon, CameraIcon, TextIcon } from "./Icons.jsx";

// Step 1 of the student flow: get the code onto the student's device.
// Designed like a chat composer: photo, pasted screenshot, pasted text, or a sample.
export default function CapturePanel({ onCode }) {
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasted, setPasted] = useState("");
  const inputRef = useRef(null);

  async function handleFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    setError("");
    setPreview(URL.createObjectURL(file));
    setLoading(true);
    try {
      onCode(await api.capture(await shrinkImage(file)));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Ctrl+V a screenshot straight into the page.
  useEffect(() => {
    function onPaste(e) {
      if (pasteMode) return;
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
      if (item) handleFile(item.getAsFile());
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  async function useSample() {
    setLoading(true);
    try {
      onCode(await api.sample());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center pt-[12vh] text-center">
      <h1 className="text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
        Understand <RotatingWord words={["every line.", "the board.", "any code."]} />
      </h1>
      <p className="mt-4 max-w-md text-[17px] leading-relaxed text-stone-500">
        Snap the screen. Highlight what confuses you. Get a clear answer without losing your place.
      </p>

      {/* Composer */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files[0]);
        }}
        className={`mt-10 w-full rounded-3xl border bg-white text-left shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_rgba(0,0,0,0.04)] transition ${
          dragging ? "border-brand ring-4 ring-brand/30" : "border-stone-200 focus-within:border-stone-300"
        }`}
      >
        {pasteMode ? (
          <textarea
            autoFocus
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder="Paste code here…"
            rows={7}
            className="block w-full resize-none rounded-t-3xl bg-transparent px-5 pt-5 font-mono text-sm text-ink placeholder:text-stone-400 focus:outline-none"
          />
        ) : preview ? (
          <div className="relative px-5 pt-5">
            <img src={preview} alt="Captured screen" className="max-h-56 rounded-xl" />
            {loading && (
              <div className="absolute inset-5 flex items-center justify-center rounded-xl bg-white/75 text-sm font-medium text-stone-600 backdrop-blur-sm">
                Reading the code…
              </div>
            )}
          </div>
        ) : (
          <button
            onClick={() => inputRef.current?.click()}
            className="block w-full px-5 pb-8 pt-5 text-left text-[15px] text-stone-400 hover:text-stone-500"
          >
            Drop a photo of the screen, or press Ctrl + V…
          </button>
        )}

        <div className="flex items-center justify-between px-3 pb-3">
          <div className="flex gap-1">
            <button
              onClick={() => {
                setPasteMode(false);
                inputRef.current?.click();
              }}
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-stone-600 hover:bg-stone-100"
            >
              <CameraIcon /> Photo
            </button>
            <button
              onClick={() => setPasteMode((v) => !v)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm hover:bg-stone-100 ${
                pasteMode ? "bg-stone-100 text-ink" : "text-stone-600"
              }`}
            >
              <TextIcon /> Paste text
            </button>
          </div>
          <button
            aria-label="Use pasted code"
            disabled={!pasteMode || !pasted.trim()}
            onClick={() => onCode({ code: pasted, language: "text" })}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-white transition hover:bg-stone-800 disabled:bg-stone-200 disabled:text-stone-400"
          >
            <ArrowUpIcon />
          </button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => handleFile(e.target.files[0])}
        />
      </div>

      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

      <button
        onClick={useSample}
        disabled={loading}
        className="mt-5 rounded-full border border-stone-200 bg-white px-4 py-1.5 text-sm text-stone-600 transition hover:border-stone-300 hover:text-ink disabled:opacity-50"
      >
        Try with sample code
      </button>
    </div>
  );
}
