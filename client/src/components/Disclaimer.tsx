export function Disclaimer({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[11px] leading-snug text-slate-400 ${className}`}>
      Take-home demo built for Virallens. Not an official Virallens product. AI answers may be
      inaccurate.
    </p>
  );
}
