import { useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import Header, { Crumb } from "../components/Header.jsx";
import Notebook, { LabelInput, LabelLine } from "../components/Notebook.jsx";
import { joinedClasses, openedNotes, rememberJoined, savedThreads, studentId, studentName } from "../storage.js";
import ReaderPage from "./ReaderPage.jsx";

/** Joining a class = writing your name on the notebook. */
function NamePage({ room, onDone }) {
  // Suggest a name we already know: this class, the Google account, or another class.
  const { user } = useAuth();
  const [name, setName] = useState(studentName(room.code) ?? user?.name ?? joinedClasses()[0]?.student ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const joined = await api.joinClass(room.code, studentId(), name);
      rememberJoined(joined.code, joined.className, joined.name);
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col">
      <Header />
      <main className="mx-auto grid max-w-[860px] flex-1 items-center gap-x-20 gap-y-10 px-6 py-12 md:grid-cols-[auto_1fr]">
        <form onSubmit={submit} className="max-md:w-full max-md:max-w-[340px]">
          <Notebook>
            <LabelLine label="Subject">{room.name}</LabelLine>
            <LabelLine label="Name">
              <LabelInput
                autoFocus
                aria-label="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                autoComplete="name"
                placeholder="Your name"
              />
            </LabelLine>
            {error && <p className="text-[13px] text-red-700">{error}</p>}
            <button
              disabled={busy || name.trim().length < 2}
              className="w-full rounded-md bg-ink py-2 text-[14.5px] font-medium text-white hover:bg-black disabled:bg-fill disabled:text-soft"
            >
              Open notebook
            </button>
          </Notebook>
        </form>
        <div>
          <h1 className="text-[34px] font-medium leading-tight tracking-tight sm:text-[44px]">Put your name on it</h1>
          <p className="mt-4 max-w-[42ch] text-[17px] leading-relaxed text-soft">
            Your teacher sees your name with your questions, so they can help you. Classmates don't. Add your roll number if
            someone has the same name.
          </p>
        </div>
      </main>
    </div>
  );
}

const day = (iso) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** Everything inside one class: its contents page, and the reader once a student opens a note. */
export default function ClassPage({ room, id, onJoined }) {
  const [renaming, setRenaming] = useState(false);
  const student = studentName(room.code);

  if (!student || renaming) {
    return (
      <NamePage
        room={room}
        onDone={() => {
          setRenaming(false);
          onJoined();
        }}
      />
    );
  }
  if (id) return <ReaderPage key={id} code={room.code} id={id} room={room} />;

  const lastId = String(openedNotes(room.code)[0]?.id);

  return (
    <div className="min-h-full">
      <Header path={<Crumb href="#/">Notebooks</Crumb>} />
      <main className="mx-auto max-w-[760px] px-6 pb-24 pt-12 sm:pt-16">
        <h1 className="break-words text-[32px] font-medium leading-tight tracking-tight sm:text-[40px]">{room.name}</h1>
        <p className="mt-2 text-[15px] text-soft">
          <span className="font-hand text-[18px] text-ink">{student}</span>
          <button onClick={() => setRenaming(true)} className="ml-3 underline underline-offset-4 hover:text-ink">
            Change name
          </button>
        </p>
        {room.materials.length === 0 ? (
          <p className="mt-12 text-[17px] text-soft">This notebook is still empty. Your teacher hasn't added any notes yet.</p>
        ) : (
          <ul className="mt-10 border-t border-line">
            {room.materials.map((m) => {
              const mine = savedThreads(`${room.code}/${m.id}`).length;
              const stopped = String(m.id) === lastId;
              return (
                <li key={m.id} className="relative border-b border-line">
                  {stopped && (
                    <span
                      aria-hidden="true"
                      className="absolute -left-1 -top-px h-8 w-3.5 bg-brand"
                      style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)" }}
                    />
                  )}
                  <a
                    href={`#/class/${room.code}/${m.id}`}
                    className="flex items-baseline justify-between gap-4 py-4 pl-6 pr-2 hover:bg-fill"
                  >
                    <span className="min-w-0 break-words text-[17px] font-medium">{m.title}</span>
                    <span className="shrink-0 text-[14px] text-soft">
                      {mine ? `${mine} margin ${mine === 1 ? "note" : "notes"}` : stopped ? "You stopped here" : day(m.createdAt)}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
