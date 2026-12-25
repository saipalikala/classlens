import { useEffect, useRef, useState } from "react";
import { rememberPlace, useAuth } from "../auth.jsx";

/** A round picture of the user, or their first letter when there is no picture. */
export function Avatar({ user, size = 32 }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };
  if (user.picture && !broken) {
    return (
      <img
        src={user.picture}
        alt=""
        style={style}
        referrerPolicy="no-referrer" // Google pictures don't load when they get a referrer
        onError={() => setBroken(true)}
        className="shrink-0 rounded-full object-cover"
      />
    );
  }
  return (
    <span
      style={style}
      className="flex shrink-0 items-center justify-center rounded-full bg-[#2a2a2a] text-[14px] font-medium text-white"
    >
      {(user.name || user.email || "?").trim()[0].toUpperCase()}
    </span>
  );
}

/** Right end of the header: "Sign in", or your picture with a small menu. */
export default function Account() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const close = (e) => (e.type === "keydown" ? e.key === "Escape" : !ref.current.contains(e.target)) && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (user === undefined) return <span className="h-8 w-8" aria-hidden="true" />; // still checking: keep the space
  if (!user) {
    if (window.location.hash.startsWith("#/signin")) return null; // already on the sign-in page
    return (
      <a
        href="#/signin"
        onClick={rememberPlace}
        className="ghost-dark ml-1 whitespace-nowrap rounded-md px-3 py-1.5"
      >
        Sign in
      </a>
    );
  }

  return (
    <div ref={ref} className="relative ml-1">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Account: ${user.name}`}
        title={user.name}
        className="flex rounded-full hover:ring-4 hover:ring-[color:var(--shell-hover)]"
      >
        <Avatar user={user} />
      </button>
      {open && (
        <div className="animate-pop-in absolute right-0 top-full z-40 mt-2 w-64 rounded-xl border border-line bg-white p-1.5 text-ink shadow-xl shadow-black/40">
          <div className="flex items-center gap-3 px-3 py-2.5">
            <Avatar user={user} size={38} />
            <div className="min-w-0">
              <p className="truncate font-medium">{user.name}</p>
              <p className="truncate text-[13.5px] text-soft">{user.email}</p>
            </div>
          </div>
          <div className="my-1 h-px bg-line" />
          <button
            onClick={() => {
              setOpen(false);
              signOut();
            }}
            className="w-full rounded-lg px-3 py-2 text-left hover:bg-fill"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
