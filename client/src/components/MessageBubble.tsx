import { useState } from "react";
import Markdown from "react-markdown";
import { Check, Copy } from "lucide-react";
import type { Message } from "../api/types";
import { BrandMark } from "./Brand";
import { useStreamedText } from "../hooks";

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard can be unavailable (http, permissions) — nothing to do */
    }
  }
  return (
    <button
      onClick={copy}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted transition hover:bg-hover hover:text-ink"
      aria-label={copied ? "Copied" : "Copy reply"}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

interface Props {
  message: Message;
  /** Reveal the reply progressively (only for a reply that just arrived). */
  stream?: boolean;
  /** Called as streamed text grows, so the page can keep it in view. */
  onStreamTick?: () => void;
}

export function MessageBubble({ message, stream = false, onStreamTick }: Props) {
  if (message.role === "user") {
    return (
      <div className="animate-fade-up flex justify-end">
        <div
          className="max-w-[85%] rounded-2xl bg-bubble px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap break-words text-ink sm:max-w-[75%]"
          title={formatTime(message.createdAt)}
        >
          {message.content}
        </div>
      </div>
    );
  }

  return <AssistantMessage message={message} stream={stream} onStreamTick={onStreamTick} />;
}

function AssistantMessage({ message, stream, onStreamTick }: Required<Pick<Props, "message" | "stream">> & Pick<Props, "onStreamTick">) {
  const { visible, done } = useStreamedText(message.content, stream, onStreamTick);

  return (
    <div className="group flex gap-4">
      <BrandMark className="mt-1.5 hidden h-5 w-5 shrink-0 text-ink sm:block" state={done ? undefined : "focusing"} />
      <div className="min-w-0 flex-1" aria-busy={!done}>
        <div className="prose-reply break-words">
          <Markdown
            components={{
              a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
            }}
          >
            {visible}
          </Markdown>
        </div>
        {done ? (
          <div className="animate-fade-up mt-2 flex items-center gap-2 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
            <CopyButton text={message.content} />
            <span className="text-xs text-faint">{formatTime(message.createdAt)}</span>
          </div>
        ) : (
          <div className="mt-2 h-7" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}
