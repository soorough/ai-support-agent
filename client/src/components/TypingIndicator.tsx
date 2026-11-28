import { BrandMark } from "./Brand";

export function TypingIndicator() {
  return (
    <div className="flex items-end gap-3" role="status" aria-label="Assistant is typing">
      <BrandMark className="h-7 w-7 shrink-0" />
      <div className="flex items-center gap-1 rounded-2xl rounded-bl-sm bg-white px-4 py-3.5 shadow-sm ring-1 ring-slate-200">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-2 w-2 animate-bounce rounded-full bg-slate-400"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </div>
  );
}
