/**
 * The Virallens "lens": a ring with an off-centre marigold focal point.
 * `state` animates it — "settle" on first paint, "focusing" while the assistant thinks.
 */
export function BrandMark({
  className = "h-6 w-6",
  state,
}: {
  className?: string;
  state?: "settle" | "focusing";
}) {
  const motion = state === "focusing" ? "lens-focusing" : state === "settle" ? "lens-settle" : "";
  return (
    <svg viewBox="0 0 24 24" className={`${className} ${motion}`} aria-hidden="true">
      <circle className="lens-ring" cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle className="lens-dot" cx="14.5" cy="9.5" r="3" fill="var(--color-marigold)" />
    </svg>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2 text-ink">
      <BrandMark className="h-5 w-5 shrink-0" />
      {!compact && (
        <span className="font-serif text-[1.05rem] font-medium tracking-tight">
          Virallens <span className="text-accent">Assist</span>
        </span>
      )}
    </div>
  );
}
