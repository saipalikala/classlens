import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "./api.js";

/*
  Who is signed in, for every page.

  What the server must provide (you write that part in server/src):
    GET  /api/auth/me      -> 200 { user: { id, name, email, picture } }, or { user: null } when signed out
    POST /api/auth/google  { credential } -> 200 { user }, and sets the session cookie
    POST /api/auth/logout  -> 204, and clears the session cookie
  "credential" is the ID token Google gives the browser. The server must check it with Google's library;
  the browser can't be trusted to say who it is.
*/

const AuthContext = createContext(null);

/** Where to go back to after signing in. */
const AFTER_SIGN_IN = "classlens:after-sign-in";
export const rememberPlace = () => sessionStorage.setItem(AFTER_SIGN_IN, window.location.hash || "#/");

export function AuthProvider({ children }) {
  // undefined = still checking, null = signed out
  const [user, setUser] = useState(undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    api.me().then(
      (data) => setUser(data?.user ?? null),
      () => setUser(null), // no session, or the server doesn't support sign-in yet
    );
  }, []);

  const signIn = useCallback(async (credential) => {
    setError("");
    try {
      const { user } = await api.signInWithGoogle(credential);
      setUser(user);
      const back = sessionStorage.getItem(AFTER_SIGN_IN);
      sessionStorage.removeItem(AFTER_SIGN_IN);
      window.location.hash = back && !back.startsWith("#/signin") ? back : "#/";
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const signOut = useCallback(async () => {
    await api.signOut().catch(() => {}); // signed out on this device either way
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, error, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
