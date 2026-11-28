import { useEffect, useRef, useState } from "react";

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Reveals `text` progressively, a few words per frame, so a reply that arrived
 * all at once reads as if it were being written. Speeds up for long replies so
 * nothing takes more than ~2.5 s. Returns the visible text and whether it's done.
 */
export function useStreamedText(text: string, enabled: boolean, onTick?: () => void) {
  const [count, setCount] = useState(() => (enabled && !prefersReducedMotion() ? 0 : text.length));
  const tickRef = useRef(onTick);
  tickRef.current = onTick;

  useEffect(() => {
    if (!enabled || prefersReducedMotion()) {
      setCount(text.length);
      return;
    }
    // Split points at word boundaries.
    const stops: number[] = [];
    const re = /\s+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) stops.push(m.index + m[0].length);
    stops.push(text.length);

    const frameMs = 28;
    const wordsPerFrame = Math.max(1, Math.ceil(stops.length / (2500 / frameMs)));
    let i = 0;
    const timer = setInterval(() => {
      i = Math.min(i + wordsPerFrame, stops.length - 1);
      setCount(stops[i]!);
      tickRef.current?.();
      if (i >= stops.length - 1) clearInterval(timer);
    }, frameMs);
    return () => clearInterval(timer);
  }, [text, enabled]);

  return { visible: text.slice(0, count), done: count >= text.length };
}
