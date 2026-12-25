import { useEffect, useReducer, useState } from "react";
import { api } from "./api.js";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { AuthProvider, useAuth } from "./auth.jsx";
import { DemoContext } from "./components/Header.jsx";
import { useHash } from "./hooks/useHash.js";
import ClassPage from "./pages/ClassPage.jsx";
import HomePage from "./pages/HomePage.jsx";
import ReaderPage from "./pages/ReaderPage.jsx";
import ScanPage from "./pages/ScanPage.jsx";
import SignInPage from "./pages/SignInPage.jsx";
import TeachPage from "./pages/TeachPage.jsx";
import { forgetClass, studentName } from "./storage.js";

// "Unit 2" comes before "Unit 10", whatever order the teacher uploaded them in.
const byTitle = (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" });

/** The class a student is in. */
function useRoom(code, id) {
  const [state, setState] = useState({});

  // Also runs when another note is opened, so newly added notes show up.
  useEffect(() => {
    if (!code) return;
    let current = true;
    api.getClass(code).then(
      (room) => current && setState({ code, room: { ...room, materials: room.materials.sort(byTitle) } }),
      (e) => {
        if (!current) return;
        const gone = e.status === 404 && studentName(code);
        if (gone) forgetClass(code); // don't keep a notebook that can't be opened
        setState({ code, error: gone ? "That class doesn't exist anymore, so its notebook was removed." : e.message });
      },
    );
    return () => {
      current = false;
    };
  }, [code, id]);

  return state.code === code ? state : {};
}

/** Draws the pages again once the account's classes have arrived. */
function Synced({ children }) {
  const { synced } = useAuth();
  return (
    <div key={synced} className="contents">
      {children}
    </div>
  );
}

export default function App() {
  const [page, rawCode, id, mode] = useHash();
  const code = page === "class" || page === "teach" ? rawCode?.toUpperCase() : undefined;
  // The server decides whether this really is the teacher (key or signed-in owner).
  const preview = page === "class" && mode === "preview";
  const { room, error } = useRoom(page === "class" && !preview ? code : undefined, id);

  const [, refresh] = useReducer((n) => n + 1, 0); // after joining or renaming, which is kept in storage
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    api
      .health()
      .then((h) => setDemo(h.mock))
      .catch(() => {});
  }, []);

  const title = room?.name ?? { scan: "Scan code", teach: "Teach", signin: "Sign in" }[page];
  useEffect(() => {
    document.title = title ? `${title} | ClassLens` : "ClassLens";
  }, [title]);

  // The keys make React start fresh when another class is opened.
  let content = <HomePage />;
  if (preview) content = <ReaderPage key={`${code}/${id}`} code={code} id={id} preview />;
  else if (page === "teach") content = <TeachPage key={code} code={code} linkKey={id} />;
  else if (page === "signin") content = <SignInPage />;
  else if (page === "scan") content = <ScanPage showCode={rawCode === "code"} />;
  else if (page === "class" && error) content = <HomePage error={error} code={code} />;
  else if (page === "class" && room) content = <ClassPage key={code} room={room} id={id} onJoined={refresh} />;
  else if (page === "class" && code)
    content = <p className="animate-thinking pt-[35vh] text-center text-sky-soft">Opening your notebook</p>;

  return (
    <AuthProvider>
      <DemoContext.Provider value={demo}>
        <div className="h-dvh overflow-y-auto">
          <ErrorBoundary key={`${page}/${code}`}>
            <Synced>{content}</Synced>
          </ErrorBoundary>
        </div>
      </DemoContext.Provider>
    </AuthProvider>
  );
}
