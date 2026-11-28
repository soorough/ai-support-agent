import { useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { applyTheme, readTheme, type ThemePref } from "../theme";

const NEXT: Record<ThemePref, ThemePref> = { system: "light", light: "dark", dark: "system" };
const ICON = { system: Monitor, light: Sun, dark: Moon };
const LABEL = { system: "Theme: system", light: "Theme: light", dark: "Theme: dark" };

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [pref, setPref] = useState<ThemePref>(readTheme);
  const Icon = ICON[pref];
  return (
    <button
      onClick={() => {
        const next = NEXT[pref];
        applyTheme(next);
        setPref(next);
      }}
      className={`rounded-lg p-1.5 text-muted transition hover:bg-hover hover:text-ink ${className}`}
      aria-label={`${LABEL[pref]} (click to change)`}
      title={LABEL[pref]}
    >
      <Icon key={pref} className="animate-fade-up h-4 w-4" />
    </button>
  );
}
