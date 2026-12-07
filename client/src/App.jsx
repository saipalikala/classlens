import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api.js";
import CapturePanel from "./components/CapturePanel.jsx";
import CodeView from "./components/CodeView.jsx";
import ThreadCard from "./components/ThreadCard.jsx";
import StatsBar from "./components/StatsBar.jsx";

let nextId = 1;

export default function App() {
  const [doc, setDoc] = useState(null); // { code, language }
  const [threads, setThreads] = useState([]);
  const [hoverLines, setHoverLines] = useState(null);
  const [stats, setStats] = useState(null);
  const [mock, setMock] = useState(false);

  useEffect(() => {
    api.health().then((h) => setMock(h.mock)).catch(() => {});
  }, []);

  const refreshStats = useCallback(() => api.stats().then(setStats).catch(() => {}), []);

  const updateThread = (id, patch) =>
    setThreads((ts) => ts.map((t) => (t.id === id ? { ...t, ...(typeof patch === "function" ? patch(t) : patch) } : t)));

  // Turn the thread's messages into API history (role + content only).
  const historyOf = (t) => t.messages.map(({ role, content }) => ({ role, content }));

  async function runRequest(thread, body) {
    updateThread(thread.id, { loading: true, error: "" });
    try {
      const r = await api.explain(body);
      updateThread(thread.id, (t) => ({
        loading: false,
        messages: [...t.messages, { role: "assistant", content: r.answer, modelLabel: r.modelLabel, tier: r.tier, cached: r.cached, costUsd: r.costUsd }],
      }));
    } catch (err) {
      updateThread(thread.id, { loading: false, error: err.message });
    } finally {
      refreshStats();
    }
  }

  // New side thread from a highlight. The main code view is never touched.
  function startThread({ selection, context, lines, mode }) {
    const thread = { id: nextId++, selection, context, lines, messages: [], loading: true, error: "" };
    setThreads((ts) => [thread, ...ts]);
    runRequest(thread, { selection, context, mode });
  }

  function askFollowUp(id, question) {
    const t = threads.find((x) => x.id === id);
    if (!t) return;
    updateThread(id, { messages: [...t.messages, { role: "user", content: question }] });
    runRequest(t, { selection: t.selection, context: t.context, mode: "deep", history: historyOf(t), question });
  }

  function goDeeper(id) {
    const t = threads.find((x) => x.id === id);
    if (!t) return;
    updateThread(id, { messages: [...t.messages, { role: "user", content: "Explain this in more depth, please." }] });
    runRequest(t, { selection: t.selection, context: t.context, mode: "deep" });
  }

  const threadLines = useMemo(() => {
    const s = new Set();
    threads.forEach((t) => {
      for (let i = t.lines[0]; i <= t.lines[1]; i++) s.add(i);
    });
    return s;
  }, [threads]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-stone-200/70 bg-canvas/80 px-6 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <span className="text-[17px] font-semibold tracking-tight text-ink">
            Class<span className="marker">Lens</span>
          </span>
          {mock && (
            <span className="rounded-full border border-stone-200 px-2 py-0.5 text-[11.5px] text-stone-500" title="No API key set on the server">
              Demo
            </span>
          )}
        </div>
        <StatsBar stats={stats} />
      </header>

      {!doc ? (
        <main className="flex-1 px-6 pb-16">
          <CapturePanel onCode={(r) => setDoc({ code: r.code, language: r.language })} />
        </main>
      ) : (
        <main className="grid flex-1 gap-5 p-5 lg:grid-cols-[1fr_400px]" style={{ height: "calc(100vh - 56px)" }}>
          <CodeView
            code={doc.code}
            language={doc.language}
            onCodeChange={(code) => setDoc((d) => ({ ...d, code }))}
            onExplain={startThread}
            activeLines={hoverLines}
            threadLines={threadLines}
            onReset={() => {
              setDoc(null);
              setThreads([]);
            }}
          />
          <aside className="flex min-h-0 flex-col">
            <h2 className="flex items-baseline gap-2 px-1 pb-3 text-[13px] font-medium text-stone-500">
              Side threads <span className="text-stone-300">{threads.length}</span>
            </h2>
            <div className="flex-1 space-y-3 overflow-y-auto pb-4 pr-1">
              {threads.length === 0 ? (
                <div className="flex flex-col items-center px-6 pt-16 text-center">
                  <p className="text-[15px] text-ink">
                    <span className="marker">Highlight</span> anything in the code.
                  </p>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-stone-400">
                    Each question opens its own thread here, so your main view stays clean.
                  </p>
                </div>
              ) : (
                threads.map((t) => (
                  <ThreadCard
                    key={t.id}
                    thread={t}
                    onAsk={askFollowUp}
                    onDeeper={goDeeper}
                    onClose={(id) => setThreads((ts) => ts.filter((x) => x.id !== id))}
                    onHover={setHoverLines}
                  />
                ))
              )}
            </div>
          </aside>
        </main>
      )}
    </div>
  );
}
