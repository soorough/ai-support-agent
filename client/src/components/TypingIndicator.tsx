import { useEffect, useState } from "react";
import { BrandMark } from "./Brand";

const PHRASES = ["Thinking", "Checking the Virallens playbook", "Putting it together"];

/** Shown while waiting for the model: the lens "focuses" and a shimmering label gently changes. */
export function TypingIndicator() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => Math.min(n + 1, PHRASES.length - 1)), 2600);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="animate-fade-up flex items-center gap-4" role="status" aria-live="polite">
      <BrandMark className="h-5 w-5 shrink-0 text-ink" state="focusing" />
      <span key={i} className="animate-fade-up text-shimmer font-serif text-[16px] italic">
        {PHRASES[i]}…
      </span>
    </div>
  );
}
