import { createContext, useContext, useEffect, useRef, useState } from "react";
import Account from "./Account.jsx";
import ThemeToggle from "./ThemeToggle.jsx";

export const DemoContext = createContext(false);

/** The open note's title. Click it to turn to another note without going back. */
export function NoteMenu({ title, notes, code }) {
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

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex max-w-full items-center gap-1.5 rounded-lg px-2 py-1.5 font-medium hover-shell"
      >
        <span className="truncate">{title}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="shrink-0">
          <path
            d="M1 3l4 4 4-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {open && (
        <ul className="animate-pop-in absolute left-0 top-full z-40 mt-1 max-h-[60vh] w-[min(340px,80vw)] overflow-y-auto rounded-xl border border-line bg-white p-1.5 text-ink shadow-xl shadow-black/40">
          {notes.map((n) => (
            <li key={n.id}>
              <a
                href={`#/class/${code}/${n.id}`}
                onClick={() => setOpen(false)}
                aria-current={n.title === title ? "page" : undefined}
                className={`block break-words rounded-lg px-3 py-2 hover:bg-fill ${n.title === title ? "font-medium" : ""}`}
              >
                {n.title}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Where you are (left) and what you can do here (right). */
export default function Header({ path, children }) {
  const demo = useContext(DemoContext);
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-edge px-4 text-[15px] sm:px-6">
      <div className="flex min-w-0 items-center gap-1">
        <a href="#/" className="mr-1 shrink-0 text-[17px] font-semibold tracking-tight">
          Class<span className="marker">Lens</span>
        </a>
        {demo && <span className="hidden shrink-0 text-[13px] text-sky-soft sm:inline">demo</span>}
        {path}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {children}
        <ThemeToggle />
        <Account />
      </div>
    </header>
  );
}

export const Crumb = ({ href, children }) => (
  <a
    href={href}
    className="hidden max-w-[28ch] shrink-0 truncate rounded-lg px-2 py-1.5 text-sky-soft hover-shell hover:text-sky sm:block"
  >
    {children}
  </a>
);

// Top-nav links hide on phones, where the wordmark and the join/sign-in actions already fill the row.
// Everything these links point to is reachable from the home page or the account menu.
export const HeaderLink = ({ href, children }) => (
  <a href={href} className="hidden rounded-lg px-3 py-1.5 hover-shell sm:inline-flex">
    {children}
  </a>
);

/**
 * On a phone, several header actions become one ⋯ button with a small popup; on wider screens
 * they stay inline. Pass actions as { label, onClick } items; the top note (if any) shows above them.
 */
export function OverflowMenu({ note, actions, label = "More actions" }) {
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
  return (
    <div ref={ref} className="relative sm:hidden">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 w-9 items-center justify-center rounded-lg hover-shell"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="3.5" cy="9" r="1.4" fill="currentColor" />
          <circle cx="9" cy="9" r="1.4" fill="currentColor" />
          <circle cx="14.5" cy="9" r="1.4" fill="currentColor" />
        </svg>
      </button>
      {open && (
        <ul className="animate-pop-in absolute right-0 top-full z-40 mt-1 w-44 overflow-hidden rounded-xl border border-line bg-white p-1.5 text-ink shadow-xl shadow-black/40">
          {note && <li className="px-3 py-1.5 text-[13px] text-soft">{note}</li>}
          {actions.map((a) => (
            <li key={a.label}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  a.onClick();
                }}
                className="w-full rounded-lg px-3 py-2 text-left hover:bg-fill"
              >
                {a.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
