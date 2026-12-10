import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { rememberPlace, useAuth } from "../auth.jsx";
import { rememberTaught, taughtClasses, teacherKey } from "../storage.js";
import Header, { Crumb, HeaderLink } from "../components/Header.jsx";
import Notebook, { LabelInput, LabelLine } from "../components/Notebook.jsx";
import SignInNote from "../components/SignInNote.jsx";
import Insights from "../components/Insights.jsx";
import Materials from "../components/Materials.jsx";

const REFRESH_MS = 5000;

const TABS = [
  ["stuck", "Where they're stuck"],
  ["questions", "Questions"],
  ["students", "Students"],
  ["notes", "Notes"],
];

const Message = ({ children }) => (
  <div className="min-h-full">
    <Header path={<Crumb href="#/teach">Classes you teach</Crumb>} />
    <p className="mx-auto max-w-md px-6 pt-[25vh] text-center text-[16px] text-soft">{children}</p>
  </div>
);

/** An empty notebook. Writing a subject on its label creates the class. */
function NewClass({ autoFocus }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");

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
    <form onSubmit={create} className="w-full sm:w-auto">
      <Notebook blank>
        <LabelLine label="Subject">
          <LabelInput
            autoFocus={autoFocus}
            aria-label="Class name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="Class name"
          />
        </LabelLine>
        {error && <p className="text-[13px] text-red-700">{error}</p>}
        <button
          disabled={!name.trim()}
          className="w-full rounded-md bg-ink py-2 text-[14.5px] font-medium text-white hover:bg-black disabled:bg-fill disabled:text-soft"
        >
          Create class
        </button>
      </Notebook>
    </form>
  );
}

function StartPage() {
  const classes = Object.entries(taughtClasses());
  return (
    <div className="min-h-full">
      <Header>
        <HeaderLink href="#/">For students</HeaderLink>
      </Header>
      <main className="mx-auto max-w-[1080px] px-6 pb-24 pt-12 sm:pt-16">
        <h1 className="max-w-[18ch] text-[32px] font-medium leading-tight tracking-tight sm:text-[40px]">
          {classes.length ? "Classes you teach" : "See where your class is stuck"}
        </h1>
        <SignInNote>Sign in to open your classes on any device, without a private link.</SignInNote>
        {classes.length === 0 && (
          <p className="mt-4 max-w-[50ch] text-[17px] leading-relaxed text-soft">
            Share your notes with a class code. When students don't understand something, you see it on your dashboard.
          </p>
        )}
        <div className="mt-10 flex flex-wrap gap-12">
          {classes.map(([code, c]) => (
            <Notebook key={code} href={`#/teach/${code}`}>
              <LabelLine label="Subject">{c.name}</LabelLine>
              <LabelLine label="Code">{code}</LabelLine>
            </Notebook>
          ))}
          <NewClass autoFocus={classes.length === 0} />
        </div>
      </main>
    </div>
  );
}

function Dashboard({ code, secret }) {
  const [room, setRoom] = useState(null);
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("");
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

  if (!room) return <Message>{error || "Opening your class"}</Message>;

  // A new class needs notes first; after that, what matters is where students are stuck.
  const current = tab || (room.materials.length ? "stuck" : "notes");
  const link = "underline decoration-stone-300 underline-offset-4 hover:text-ink";

  return (
    <div className="min-h-full">
      <Header path={<Crumb href="#/teach">Classes you teach</Crumb>} />
      <main className="mx-auto max-w-[760px] px-6 pb-24 pt-10 sm:pt-14">
        <h1 className="break-words text-[28px] font-medium leading-tight tracking-tight sm:text-[40px]">{room.name}</h1>
        <p className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[14.5px] text-soft">
          <span>
            Class code{" "}
            <strong className="ml-1 select-all font-mono text-[20px] font-semibold tracking-wider text-ink">{code}</strong>
          </span>
          <button onClick={() => copy("student", `/class/${code}`)} className={link}>
            {copied === "student" ? "Copied" : "Copy student link"}
          </button>
          {secret && (
            <button
              onClick={() => copy("teacher", `/teach/${code}/${secret}`)}
              title="Opens this dashboard on another device. Keep it private."
              className={link}
            >
              {copied === "teacher" ? "Copied. Keep it private" : "Copy my private link"}
            </button>
          )}
        </p>

        <div role="tablist" className="mt-8 flex gap-6 overflow-x-auto overflow-y-hidden border-b border-line text-[15px]">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={current === key}
              onClick={() => setTab(key)}
              className={`shrink-0 border-b-2 pb-3 ${current === key ? "border-ink font-medium" : "border-transparent text-soft hover:text-ink"}`}
            >
              {label}
              {key === "students" && data.roster.length > 0 && <span className="ml-1.5 text-soft">{data.roster.length}</span>}
            </button>
          ))}
        </div>
        {error && <p className="pt-4 text-[14.5px] text-red-700">{error}</p>}
        <div className="pt-8">
          {current === "notes" ? (
            <Materials code={code} secret={secret} materials={room.materials} onChange={refresh} />
          ) : (
            <Insights code={code} secret={secret} data={data} tab={current} onChange={refresh} />
          )}
        </div>
      </main>
    </div>
  );
}

/** Teacher side: create a class, share material, see where students get stuck. */
export default function TeachPage({ code, linkKey }) {
  const [error, setError] = useState("");
  const { user } = useAuth();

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
  // Without the key on this browser, a signed-in owner is still recognised by the server.
  if (!secret && !user) {
    return (
      <Message>
        This browser can't manage class {code}.{" "}
        <a href="#/signin" onClick={rememberPlace} className="underline underline-offset-4 hover:text-ink">
          Sign in
        </a>{" "}
        or open your private teacher link here.
      </Message>
    );
  }
  return <Dashboard code={code} secret={secret} />;
}
