import { rememberPlace, useAuth } from "../auth.jsx";

/** A quiet reminder for people who aren't signed in. */
export default function SignInNote({ children }) {
  const { user } = useAuth();
  if (user !== null) return null; // signed in, or still checking
  return (
    <p className="mt-3 text-[15px] text-sky-soft">
      <a href="#/signin" onClick={rememberPlace} className="text-sky underline underline-offset-4">
        {children}
      </a>
    </p>
  );
}
