import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { savedThreads, saveThreads } from "../storage.js";

let nextId = Date.now(); // stays unique next to saved threads

const byId = (a, b) => a.id - b.id;
const answered = (t) => !t.loading && t.messages.some((m) => m.role === "assistant");

/** What is saved of a note: no loading state, no AI usage details. */
const keep = ({ id, selection, context, place, anchor, general, messages }) => ({
  id,
  selection,
  context,
  place,
  anchor,
  general: Boolean(general),
  messages: messages.map(({ role, content, tier }) => ({ role, content, tier })),
});

/**
 * Keeps the account's copy of the notes the same as this page:
 * first merges the account's notes with this browser's, then saves every change.
 */
function useAccountCopy(account, threads, setThreads) {
  const saved = useRef(new Map()); // note id -> what the account has, as JSON
  const [ready, setReady] = useState(false);
  const where = account && `${account.code}/${account.id}`;

  useEffect(() => {
    if (!where) return;
    let gone = false;
    saved.current = new Map();
    setReady(false);
    api.getNotes(account.code, account.id).then(
      ({ notes }) => {
        if (gone) return;
        for (const n of notes) saved.current.set(n.id, JSON.stringify(keep(n)));
        // Notes from the account win; notes only on this browser are uploaded by the effect below.
        setThreads((local) => {
          const fromAccount = new Set(notes.map((n) => n.id));
          return [
            ...notes.map((n) => ({ ...n, loading: false, error: "" })),
            ...local.filter((t) => !fromAccount.has(t.id)),
          ].sort(byId);
        });
        setReady(true);
      },
      () => {}, // offline, or the server doesn't keep notes yet: this browser's copy still works
    );
    return () => {
      gone = true;
    };
  }, [where]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!where || !ready) return;
    const now = new Set();
    for (const t of threads.filter(answered)) {
      now.add(t.id);
      const json = JSON.stringify(keep(t));
      if (saved.current.get(t.id) === json) continue;
      saved.current.set(t.id, json);
      api.saveNote(account.code, account.id, keep(t)).catch(() => saved.current.delete(t.id)); // try again on the next change
    }
    for (const id of [...saved.current.keys()]) {
      if (now.has(id) || threads.some((t) => t.id === id)) continue; // still there, maybe waiting for an answer
      saved.current.delete(id);
      api.deleteNote(account.code, account.id, id).catch(() => {});
    }
  }, [where, ready, threads]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * The margin notes on one document. Every highlight is its own small conversation,
 * so the AI only gets the text that matters for that question.
 * @param {object} extra    sent with every request, e.g. which class material the student is reading
 * @param {string} saveAs   name to remember the notes under on this device
 * @param {object} account  { code, id } when signed in: the notes are also kept in the account
 * @param {string} secret   teacher key, only when a teacher previews their own notes
 */
export function useThreads({ extra, secret, saveAs, account } = {}) {
  const [threads, setThreads] = useState(() => (saveAs ? savedThreads(saveAs).sort(byId) : []));

  useEffect(() => {
    if (saveAs) saveThreads(saveAs, threads);
  }, [saveAs, threads]);

  useAccountCopy(account, threads, setThreads);

  const update = (id, change) => setThreads((ts) => ts.map((t) => (t.id === id ? { ...t, ...change(t) } : t)));

  async function run(thread, body) {
    update(thread.id, () => ({ loading: true, error: "", lastRequest: body }));
    try {
      const { answer, ...meta } = await api.explain(
        { selection: thread.selection, context: thread.context, place: thread.place, general: thread.general, ...body, ...extra },
        secret,
      );
      update(thread.id, (t) => ({ loading: false, messages: [...t.messages, { role: "assistant", content: answer, ...meta }] }));
    } catch (err) {
      update(thread.id, () => ({ loading: false, error: err.message }));
    }
  }

  const say = (id, content) => update(id, (t) => ({ messages: [...t.messages, { role: "user", content }] }));

  return {
    threads,
    /** Explain a highlight, or answer a typed question about it. */
    start({ question, ...highlight }) {
      const messages = question ? [{ role: "user", content: question }] : [];
      const thread = { id: nextId++, ...highlight, messages, loading: true, error: "" };
      setThreads((ts) => [...ts, thread]);
      run(thread, question ? { mode: "deep", question } : { mode: "quick" });
      return thread.id;
    },
    ask(thread, question) {
      say(thread.id, question);
      const history = thread.messages.map(({ role, content }) => ({ role, content }));
      run(thread, { mode: "deep", history, question });
    },
    explainMore(thread) {
      say(thread.id, "Explain this in more detail");
      run(thread, { mode: "deep" });
    },
    retry: (thread) => run(thread, thread.lastRequest),
    remove: (id) => setThreads((ts) => ts.filter((t) => t.id !== id)),
    clear: () => setThreads([]),
  };
}
