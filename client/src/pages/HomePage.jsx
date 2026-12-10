import { useState } from "react";
import { api } from "../api.js";
import Header, { HeaderLink } from "../components/Header.jsx";
import Notebook, { LabelInput, LabelLine } from "../components/Notebook.jsx";
import SignInNote from "../components/SignInNote.jsx";
import { joinedClasses, openedNotes } from "../storage.js";

/** An empty notebook. Writing the class code on its label joins the class. */
function NewNotebook({ first, autoFocus, initial = "", givenError = "" }) {
  const [code, setCode] = useState(initial);
  const [error, setError] = useState(givenError);
  const [busy, setBusy] = useState(false);

  async function join(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.getClass(code);
      window.location.hash = `/class/${code}`;
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={join} className="w-full sm:w-auto">
      <Notebook blank={!first}>
        <LabelLine label="Code">
          <LabelInput
            autoFocus={autoFocus}
            aria-label="Class code"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
              setError("");
            }}
            maxLength={6}
            autoComplete="off"
            placeholder="ABC234"
            className="tracking-widest"
          />
        </LabelLine>
        <p className={`text-[13px] leading-snug ${error ? "text-red-700" : "text-soft"}`}>
          {error || "Write the code from your teacher."}
        </p>
        <button
          disabled={code.length !== 6 || busy}
          className="w-full rounded-md bg-ink py-2 text-[14.5px] font-medium text-white hover:bg-black disabled:bg-fill disabled:text-soft"
        >
          Join class
        </button>
      </Notebook>
    </form>
  );
}

/** A student's notebooks, one for each class. */
export default function HomePage({ error, code }) {
  const classes = joinedClasses();
  const nav = (
    <Header>
      <HeaderLink href="#/scan">Scan code</HeaderLink>
      <HeaderLink href="#/teach">For teachers</HeaderLink>
    </Header>
  );

  if (classes.length === 0) {
    return (
      <div className="flex min-h-full flex-col">
        {nav}
        <main className="mx-auto grid max-w-[940px] flex-1 items-center gap-x-20 gap-y-12 px-6 py-14 md:grid-cols-[1fr_auto]">
          <div>
            <h1 className="text-[40px] font-medium leading-[1.08] tracking-tight sm:text-[56px]">
              Class notes that <span className="marker">explain themselves</span>
            </h1>
            <p className="mt-6 max-w-[42ch] text-[18px] leading-relaxed text-soft">
              Read your teacher's notes here. Highlight what you don't understand, and the explanation appears in the margin.
            </p>
          </div>
          <div className="max-md:w-full max-md:max-w-[340px]">
            <NewNotebook key={code} first autoFocus initial={code} givenError={error} />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col">
      {nav}
      <main className="mx-auto w-full max-w-[1080px] px-6 pb-24 pt-12 sm:pt-16">
        <h1 className="text-[32px] font-medium tracking-tight sm:text-[40px]">Your notebooks</h1>
        <SignInNote>Sign in to keep your notebooks and margin notes on every device.</SignInNote>
        <div className="mt-10 flex flex-wrap gap-x-12 gap-y-12">
          {classes.map((c) => {
            const last = openedNotes(c.code)[0];
            return (
              <Notebook
                key={c.code}
                href={`#/class/${c.code}`}
                ribbon={last && { href: `#/class/${c.code}/${last.id}`, title: last.title }}
              >
                <LabelLine label="Subject">{c.name}</LabelLine>
                <LabelLine label="Name">{c.student}</LabelLine>
              </Notebook>
            );
          })}
          <NewNotebook key={code} autoFocus={Boolean(error)} initial={code} givenError={error} />
        </div>
      </main>
    </div>
  );
}
