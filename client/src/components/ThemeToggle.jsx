import { useEffect, useState } from "react";
import { MoonIcon, SunIcon } from "./Icons.jsx";

const KEY = "classlens-theme";

// The no-flash script in index.html has already set this before React mounts.
const current = () =>
  typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";

/** Switches the whole app between the dark "Platinum" desk and the light one. Remembered on this device. */
export default function ThemeToggle() {
  const [theme, setTheme] = useState(current);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* private mode / storage blocked — the choice just won't persist */
    }
  }, [theme]);

  const dark = theme === "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover-shell"
    >
      {dark ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
