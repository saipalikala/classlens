import { useState } from "react";
import { api } from "../api.js";

let nextId = 1;

/**
 * Side threads: each highlight gets its own small conversation.
 * @param {object} extra  sent with every request, e.g. which class material the student is reading
 * @param {string} secret teacher key, only when a teacher previews their own notes
 */
export function useThreads({ extra, secret, onSettled } = {}) {
  const [threads, setThreads] = useState([]);

  const update = (id, change) => setThreads((ts) => ts.map((t) => (t.id === id ? { ...t, ...change(t) } : t)));

  async function run(thread, body) {
    update(thread.id, () => ({ loading: true, error: "" }));
    try {
      const { answer, ...meta } = await api.explain(
        {
          selection: thread.selection,
          context: thread.context,
          place: thread.place,
          ...body,
          ...extra,
        },
        secret,
      );
      update(thread.id, (t) => ({ loading: false, messages: [...t.messages, { role: "assistant", content: answer, ...meta }] }));
    } catch (err) {
      update(thread.id, () => ({ loading: false, error: err.message }));
    } finally {
      onSettled?.();
    }
  }

  const say = (id, content) => update(id, (t) => ({ messages: [...t.messages, { role: "user", content }] }));

  return {
    threads,
    start({ mode, ...highlight }) {
      const thread = { id: nextId++, ...highlight, messages: [], loading: true, error: "" };
      setThreads((ts) => [thread, ...ts]);
      run(thread, { mode });
    },
    ask(thread, question) {
      say(thread.id, question);
      const history = thread.messages.map(({ role, content }) => ({ role, content }));
      run(thread, { mode: "deep", history, question });
    },
    goDeeper(thread) {
      say(thread.id, "Explain this in more depth, please.");
      run(thread, { mode: "deep" });
    },
    close: (id) => setThreads((ts) => ts.filter((t) => t.id !== id)),
    clear: () => setThreads([]),
  };
}
