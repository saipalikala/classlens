import { useEffect, useRef, useState } from "react";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const SCRIPT = "https://accounts.google.com/gsi/client";

let loading;
/** Google's sign-in script, loaded once and only on pages that show the button. */
function loadGoogle() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => {
      loading = undefined; // allow another try
      reject(new Error("Google sign-in couldn't load. Check your connection."));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Google's own "Sign in with Google" button. Google requires its look, so we don't restyle it.
 * @param {(credential: string) => void} onCredential  gets the ID token to send to our server
 */
export default function GoogleButton({ onCredential }) {
  const box = useRef(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;
  const [error, setError] = useState(
    CLIENT_ID ? "" : "Sign-in isn't set up yet: VITE_GOOGLE_CLIENT_ID is missing in client/.env.",
  );

  useEffect(() => {
    if (!CLIENT_ID) return;
    let gone = false;
    loadGoogle().then(
      (google) => {
        if (gone) return;
        google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: ({ credential }) => callback.current(credential),
          ux_mode: "popup",
          context: "signin",
        });
        google.accounts.id.renderButton(box.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "signin_with",
          logo_alignment: "left",
          width: Math.min(box.current.offsetWidth || 320, 400),
        });
      },
      (err) => !gone && setError(err.message),
    );
    return () => {
      gone = true;
      // StrictMode runs this effect twice: clear the previously-rendered button so a second one
      // isn't appended below the first.
      if (box.current) box.current.innerHTML = "";
    };
  }, []);

  return (
    <div>
      <div ref={box} className="min-h-11 w-full" />
      {error && <p className="mt-2 text-[14px] text-red-700">{error}</p>}
    </div>
  );
}
