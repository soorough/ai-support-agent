import { useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Brand } from "./Brand";
import { Disclaimer } from "./Disclaimer";
import { ThemeToggle } from "./ThemeToggle";
import { AuthIllustration } from "./AuthIllustration";

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-full lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Illustration (desktop) */}
      <aside className="hidden p-3 lg:block">
        <div className="h-full overflow-hidden rounded-3xl">
          <AuthIllustration />
        </div>
      </aside>

      {/* Form */}
      <div className="flex min-h-full flex-col px-5 py-6 sm:px-10">
        <header className="flex items-center justify-between">
          <div className="lg:invisible">
            <Brand />
          </div>
          <ThemeToggle />
        </header>
        <main className="flex flex-1 items-center justify-center py-10">
          <div className="animate-fade-up w-full max-w-[380px]">
            <h1 className="font-serif text-[2.2rem] leading-tight font-normal tracking-tight text-ink">{title}</h1>
            <p className="mt-2 text-[15px] text-muted">{subtitle}</p>
            <div className="mt-8">{children}</div>
          </div>
        </main>
        <Disclaimer className="text-center" />
      </div>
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
  const isPassword = props.type === "password";
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink-soft">
        {props.label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && visible ? "text" : props.type}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          autoComplete={props.autoComplete}
          minLength={props.minLength}
          placeholder={props.placeholder}
          required
          className={`block w-full rounded-xl border border-line bg-card px-3.5 py-3 text-[15px] text-ink shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition outline-none placeholder:text-faint focus:border-accent/60 focus:ring-4 focus:ring-accent/10 focus-visible:outline-none ${
            isPassword ? "pr-11" : ""
          }`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible}
            aria-controls={id}
            title={visible ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-1.5 my-auto flex h-8 w-8 items-center justify-center rounded-lg text-faint transition hover:bg-hover hover:text-ink"
          >
            {visible ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
          </button>
        )}
      </div>
      {props.hint && <p className="mt-1.5 text-xs text-faint">{props.hint}</p>}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="animate-fade-up rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13.5px] text-danger">
      {message}
    </div>
  );
}

export function SubmitButton({ loading, children }: { loading: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="group flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-3 py-3 text-[15px] font-medium text-on-ink transition hover:opacity-90 disabled:opacity-50"
    >
      {loading ? "One moment…" : children}
      {!loading && <span className="transition-transform group-hover:translate-x-0.5">→</span>}
    </button>
  );
}
