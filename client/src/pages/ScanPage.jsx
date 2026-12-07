import { useMemo, useState } from "react";
import CapturePanel from "../components/CapturePanel.jsx";
import CodeView from "../components/CodeView.jsx";
import Workspace from "../components/Workspace.jsx";
import { useThreads } from "../hooks/useThreads.js";

/** Photo of the board -> code -> highlight to understand. */
export default function ScanPage({ onSettled }) {
  const [doc, setDoc] = useState(null); // { code, language }
  const [hoverLines, setHoverLines] = useState(null);
  const threads = useThreads({ onSettled });

  const threadLines = useMemo(() => {
    const s = new Set();
    threads.threads.forEach(({ lines: [from, to] }) => {
      for (let i = from; i <= to; i++) s.add(i);
    });
    return s;
  }, [threads.threads]);

  if (!doc) {
    return (
      <main className="flex-1 px-6 pb-16">
        <CapturePanel onCode={(r) => setDoc({ code: r.code, language: r.language })} />
      </main>
    );
  }

  return (
    <Workspace threads={threads} onHover={(t) => setHoverLines(t?.lines ?? null)} hint="anything in the code.">
      <CodeView
        code={doc.code}
        language={doc.language}
        onCodeChange={(code) => setDoc((d) => ({ ...d, code }))}
        onExplain={threads.start}
        activeLines={hoverLines}
        threadLines={threadLines}
        onReset={() => {
          setDoc(null);
          threads.clear();
        }}
      />
    </Workspace>
  );
}
