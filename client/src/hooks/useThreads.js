import { useEffect, useState } from "react";
import { api } from "../api.js";
import { savedThreads, saveThreads } from "../storage.js";

let nextId = Date.now(); // stays unique next to saved threads

/**
 * The margin notes on one document. Every highlight is its own small conversation,
 * so the AI only gets the text that matters for that question.
 * @param {object} extra  sent with every request, e.g. which class material the student is reading
 * @param {string} saveAs  name to remember the notes under on this device
 * @param {string} secret teacher key, only when a teacher previews their own notes
 */
export function useThreads({ extra, secret, saveAs } = {}) {
  const [threads, setThreads] = useState(() => (saveAs ? savedThreads(saveAs).sort((a, b) => a.id - b.id) : []));

  useEffect(() => {
    if (saveAs) saveThreads(saveAs, threads);
  }, [saveAs, threads]);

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
