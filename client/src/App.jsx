import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import StatsBar from "./components/StatsBar.jsx";
import { NeedsName } from "./components/NameForm.jsx";
import { useHash } from "./hooks/useHash.js";
import ClassPage from "./pages/ClassPage.jsx";
import ReaderPage from "./pages/ReaderPage.jsx";
import ScanPage from "./pages/ScanPage.jsx";
import TeachPage from "./pages/TeachPage.jsx";
import { teacherKey } from "./storage.js";

const NAV = [
  { label: "Scan", href: "#/", page: undefined },
  { label: "Class", href: "#/class", page: "class" },
  { label: "Teach", href: "#/teach", page: "teach" },
];

export default function App() {
  const [page, rawCode, id, mode] = useHash();
  const code = rawCode?.toUpperCase();
  const preview = mode === "preview" && Boolean(teacherKey(code));
  const [stats, setStats] = useState(null);
  const [mock, setMock] = useState(false);

  useEffect(() => {
    api.health().then((h) => setMock(h.mock)).catch(() => {});
  }, []);

  const refreshStats = useCallback(() => api.stats().then(setStats).catch(() => {}), []);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-4 border-b border-stone-200/70 bg-canvas/80 px-4 backdrop-blur-xl sm:px-6">
        <div className="flex items-center gap-3 sm:gap-6">
          <a href="#/" className="text-[17px] font-semibold tracking-tight text-ink">
            Class<span className="marker">Lens</span>
          </a>
          <nav className="flex">
            {NAV.map((n) => (
              <a
                key={n.label}
                href={n.href}
                aria-current={page === n.page ? "page" : undefined}
                className={`rounded-full px-3 py-1 text-[13.5px] hover:text-ink ${page === n.page ? "bg-stone-200/60 text-ink" : "text-stone-500"}`}
              >
                {n.label}
              </a>
            ))}
          </nav>
          {mock && (
            <span className="rounded-full border border-stone-200 px-2 py-0.5 text-[11.5px] text-stone-500" title="No API key set on the server">
              Demo
            </span>
          )}
        </div>
        {!page && <StatsBar stats={stats} />}
      </header>

      {/* The keys make React start fresh when the class or material changes. */}
      {page === "class" && id && preview ? (
        <ReaderPage key={`${code}/${id}/preview`} code={code} id={id} preview />
      ) : page === "class" && id ? (
        <NeedsName key={`${code}/${id}`} code={code}>
          <ReaderPage code={code} id={id} />
        </NeedsName>
      ) : page === "class" ? (
        <ClassPage key={code} code={code} />
      ) : page === "teach" ? (
        <TeachPage key={code} code={code} linkKey={id} />
      ) : (
        <ScanPage onSettled={refreshStats} />
      )}
    </div>
  );
}
