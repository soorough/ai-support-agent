import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp } from "lucide-react";

const MAX_LENGTH = 4000;

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled: boolean;
  placeholder?: string;
  autoFocus?: boolean;
}

export function Composer({ value, onChange, onSend, disabled, placeholder, autoFocus = true }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Grow with content, up to a limit.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [value]);

  useEffect(() => {
    if (!disabled && autoFocus) ref.current?.focus();
  }, [disabled, autoFocus]);

  const tooLong = value.length > MAX_LENGTH;
  const canSend = !disabled && value.trim().length > 0 && !tooLong;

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
    <form
      onSubmit={submit}
      onClick={() => ref.current?.focus()}
      className="cursor-text rounded-2xl border border-line bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03),0_6px_24px_-8px_rgba(60,50,30,0.12)] transition focus-within:border-line-strong"
    >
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
        placeholder={placeholder ?? "How can we help?"}
        className="block max-h-60 w-full resize-none bg-transparent px-4 pt-4 pb-1 text-[15.5px] leading-relaxed text-ink outline-none placeholder:text-faint focus-visible:outline-none"
      />
      <div className="flex items-center justify-between gap-3 px-3 pb-3">
        <span className={`pl-1 text-xs ${tooLong ? "text-danger" : "text-faint"}`}>
          {value.length > MAX_LENGTH * 0.8 ? `${value.length.toLocaleString()} / ${MAX_LENGTH.toLocaleString()}` : ""}
        </span>
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-on-ink transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-25"
        >
          <ArrowUp className="h-4 w-4" strokeWidth={2.4} />
        </button>
      </div>
    </form>
  );
}
