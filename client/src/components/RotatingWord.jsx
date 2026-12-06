import { useEffect, useState } from "react";

// Lightweight rotating word (pure CSS animation, no library).
export default function RotatingWord({ words, interval = 2400 }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((n) => (n + 1) % words.length), interval);
    return () => clearInterval(id);
  }, [words.length, interval]);

  return (
    <span key={i} className="animate-word-in inline-block">
      <span className="marker">{words[i]}</span>
    </span>
  );
}
