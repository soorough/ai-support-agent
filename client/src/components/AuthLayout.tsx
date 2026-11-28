import type { ReactNode } from "react";
import { Brand } from "./Brand";
import { Disclaimer } from "./Disclaimer";
import { ThemeToggle } from "./ThemeToggle";

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col px-5 py-6">
      <header className="flex items-center justify-between">
        <Brand />
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-center justify-center py-10">
        <div className="animate-fade-up w-full max-w-[380px]">
          <h1 className="text-center font-serif text-[2.1rem] leading-tight font-normal tracking-tight text-ink">
            {title}
          </h1>
          <p className="mt-2 text-center text-[15px] text-muted">{subtitle}</p>
          <div className="mt-8 rounded-2xl border border-line bg-card p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_30px_-12px_rgba(60,50,30,0.15)]">
            {children}
          </div>
        </div>
      </main>
      <Disclaimer className="text-center" />
    </div>
  );
}

export function Field(props: {
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  hint?: string;
  minLength?: number;
  placeholder?: string;
}) {
  const id = props.label.toLowerCase().replace(/\s+/g, "-");
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink-soft">
        {props.label}
      </label>
      <input
        id={id}
        type={props.type}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        autoComplete={props.autoComplete}
        minLength={props.minLength}
        placeholder={props.placeholder}
        required
        className="block w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-[15px] text-ink transition outline-none placeholder:text-faint focus:border-line-strong focus:bg-card focus-visible:outline-none"
      />
      {props.hint && <p className="mt-1.5 text-xs text-faint">{props.hint}</p>}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-[13.5px] text-danger">
      {message}
    </div>
  );
}

export function SubmitButton({ loading, children }: { loading: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="w-full rounded-lg bg-ink px-3 py-2.5 text-[15px] font-medium text-on-ink transition hover:opacity-90 disabled:opacity-50"
    >
      {loading ? "One moment…" : children}
    </button>
  );
}
