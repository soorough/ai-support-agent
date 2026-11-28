export function Disclaimer({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[11.5px] leading-snug text-faint ${className}`}>
      AI can make mistakes. Take-home demo for Virallens — not an official Virallens product.
    </p>
  );
}
