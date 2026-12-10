import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "./api.js";
import {
  claimedBy,
  clearThisDevice,
  joinedClasses,
  markClaimed,
  rememberJoined,
  rememberTaught,
  studentId,
  taughtClasses,
} from "./storage.js";

/*
  Who is signed in, for every page.
  The routes the server must provide are listed in docs/accounts-api.md.
*/

const AuthContext = createContext(null);

/** Where to go back to after signing in. */
const AFTER_SIGN_IN = "classlens:after-sign-in";
export const rememberPlace = () => sessionStorage.setItem(AFTER_SIGN_IN, window.location.hash || "#/");

/**
 * Brings this browser and the account together:
 * 1. Once per account: classes made or joined here before signing in are moved into the account.
 * 2. Every time: the account's classes are copied here, so every page can show them straight away.
 * Returns true when that changed something, so pages only redraw when there is something new.
 * A server without these routes yet just answers 404, and everything keeps working as before.
 */
async function syncAccount(user) {
  if (claimedBy() !== user.id) {
    const classes = Object.entries(taughtClasses())
      .filter(([, c]) => c.key)
      .map(([code, c]) => ({ code, key: c.key }));
    const students = joinedClasses().map((c) => ({ code: c.code, studentId: studentId() }));
    if (classes.length || students.length) await api.claim({ classes, students });
    markClaimed(user.id);
  }
  const before = JSON.stringify([taughtClasses(), joinedClasses()]);
  const { teaching, joined } = await api.myClasses();
  for (const c of teaching) rememberTaught(c.code, c.name, taughtClasses()[c.code]?.key);
  for (const c of [...joined].reverse()) rememberJoined(c.code, c.name, c.student);
  return JSON.stringify([taughtClasses(), joinedClasses()]) !== before; // anything new to show?
}

export function AuthProvider({ children }) {
  // undefined = still checking, null = signed out
  const [user, setUser] = useState(undefined);
  const [error, setError] = useState("");
  const [synced, setSynced] = useState(0); // counts finished syncs, so pages show the account's classes

  const welcome = useCallback(async (user) => {
    setUser(user);
    try {
      if (await syncAccount(user)) setSynced((n) => n + 1);
    } catch {
      // Not supported by the server yet, or offline. This browser's own data still works.
    }
  }, []);

  useEffect(() => {
    api.me().then(
      (data) => (data?.user ? welcome(data.user) : setUser(null)),
      () => setUser(null), // no session, or the server doesn't support sign-in yet
    );
  }, [welcome]);

  const signIn = useCallback(
    async (credential) => {
      setError("");
      try {
        const { user } = await api.signInWithGoogle(credential);
        await welcome(user);
        const back = sessionStorage.getItem(AFTER_SIGN_IN);
        sessionStorage.removeItem(AFTER_SIGN_IN);
        window.location.hash = back && !back.startsWith("#/signin") ? back : "#/";
      } catch (err) {
        setError(err.message);
      }
    },
    [welcome],
  );

  const signOut = useCallback(async () => {
    await api.signOut().catch(() => {}); // signed out on this device either way
    // Everything is in the account now. On a shared lab computer the next student must not see it.
    clearThisDevice();
    setUser(null);
    window.location.hash = "#/";
  }, []);

  return <AuthContext.Provider value={{ user, error, synced, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
