import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { rememberTaught, taughtClasses, teacherKey } from "../storage.js";
import ClassList from "../components/ClassList.jsx";
import Insights from "../components/Insights.jsx";
import Materials from "../components/Materials.jsx";

const REFRESH_MS = 5000;

const Message = ({ children }) => <main className="mx-auto max-w-md px-6 pt-24 text-center text-[15px] text-stone-600">{children}</main>;

function StartPage() {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const mine = Object.entries(taughtClasses()).map(([code, c]) => ({ code, name: c.name }));

  async function create(e) {
    e.preventDefault();
    try {
      const c = await api.createClass(name);
      rememberTaught(c.code, c.name, c.teacherKey);
      window.location.hash = `/teach/${c.code}`;
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-6 pb-16 pt-[12vh]">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">See where your class is stuck</h1>
      <p className="mt-3 text-[16px] leading-relaxed text-stone-500">
        Share your notes with a class code. When students highlight something they don't understand, it shows up here.
      </p>
      <form onSubmit={create} className="mt-8 flex gap-2">
        <input
          aria-label="Class name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          placeholder="Python, Section A"
          className="min-w-0 flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-[15px] placeholder:text-stone-400 focus:border-stone-400 focus:outline-none"
        />
        <button
          disabled={!name.trim()}
          className="rounded-2xl bg-ink px-5 text-[15px] font-medium text-white hover:bg-stone-800 disabled:bg-stone-200 disabled:text-stone-500"
        >
          Create class
        </button>
      </form>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <ClassList title="Classes you teach" path="teach" classes={mine} />
    </main>
  );
}

function Dashboard({ code, secret }) {
  const [room, setRoom] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [c, i] = await Promise.all([api.getClass(code), api.insights(code, secret)]);
      setRoom(c);
      setData(i);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, [code, secret]);

  // Check for new questions every few seconds while the tab is visible.
  useEffect(() => {
    refresh();
    const timer = setInterval(() => !document.hidden && refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  async function copy(what, path) {
    await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}#${path}`);
    setCopied(what);
    setTimeout(() => setCopied(""), 1500);
  }

  if (!room) return <Message>{error || "Opening your class…"}</Message>;
  const link = "text-[13.5px] text-stone-600 underline decoration-stone-300 underline-offset-4 hover:text-ink";

  return (
    <main className="mx-auto w-full max-w-5xl px-6 pb-20 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-stone-200 pb-8">
        <div className="min-w-0">
          <h1 className="break-words text-3xl font-semibold tracking-tight text-ink">{room.name}</h1>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
            <button onClick={() => copy("student", `/class/${code}`)} className={link}>
              {copied === "student" ? "Copied" : "Copy student link"}
            </button>
            <button
              onClick={() => copy("teacher", `/teach/${code}/${secret}`)}
              title="Opens this dashboard on another device. Keep it private."
              className={link}
            >
              {copied === "teacher" ? "Copied. Keep it private" : "Copy my private teacher link"}
            </button>
          </div>
        </div>
        <div>
          <p className="text-[13px] text-stone-500">Class code</p>
          <p className="font-mono text-4xl font-semibold tracking-[0.12em] text-ink">
            <span className="marker">{code}</span>
          </p>
        </div>
      </div>
      {error && <p className="mt-4 text-[13.5px] text-red-600">{error}</p>}
      <div className="mt-10 grid gap-14 lg:grid-cols-[1fr_320px]">
        <Insights code={code} secret={secret} data={data} onChange={refresh} />
        <Materials code={code} secret={secret} materials={room.materials} onChange={refresh} />
      </div>
    </main>
  );
}

/** Teacher side: create a class, share material, see where students get stuck. */
export default function TeachPage({ code, linkKey }) {
  const [error, setError] = useState("");

  // Opened from the private teacher link: check the key, save it, and take it out of the address bar.
  useEffect(() => {
    if (!linkKey) return;
    Promise.all([api.getClass(code), api.insights(code, linkKey)]).then(
      ([c]) => {
        rememberTaught(c.code, c.name, linkKey);
        window.location.replace(`#/teach/${c.code}`);
      },
      (e) => setError(e.message),
    );
  }, [code, linkKey]);

  if (!code) return <StartPage />;
  if (linkKey) return <Message>{error || "Opening your class…"}</Message>;
  const secret = teacherKey(code);
  if (!secret) return <Message>This browser can't manage class {code}. Open your private teacher link here.</Message>;
  return <Dashboard code={code} secret={secret} />;
}
