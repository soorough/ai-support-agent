import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";

const MAX_LENGTH = 4000;

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled: boolean;
}

export function Composer({ value, onChange, onSend, disabled }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Grow with content, up to a limit.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  useEffect(() => {
    if (!disabled) ref.current?.focus();
  }, [disabled]);

  const canSend = !disabled && value.trim().length > 0 && value.length <= MAX_LENGTH;

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (canSend) onSend();
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={submit} className="relative">
      <label htmlFor="composer" className="sr-only">
        Message
      </label>
      <textarea
        id="composer"
        ref={ref}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Ask about services, pricing, onboarding, billing…"
        className="block w-full resize-none rounded-2xl border border-slate-300 bg-white py-3 pr-14 pl-4 text-[15px] shadow-sm outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
      />
      <button
        type="submit"
        disabled={!canSend}
        aria-label="Send message"
        className="absolute right-2 bottom-2 flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
      >
        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth={2.2}>
          <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="mt-1.5 flex justify-between px-1 text-[11px] text-slate-400">
        <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line</span>
        {value.length > MAX_LENGTH * 0.8 && (
          <span className={value.length > MAX_LENGTH ? "text-red-500" : ""}>
            {value.length}/{MAX_LENGTH}
          </span>
        )}
      </div>
    </form>
  );
}
