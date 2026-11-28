import Markdown from "react-markdown";
import type { Message } from "../api/types";
import { BrandMark } from "./Brand";

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function MessageBubble({ message }: { message: Message }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] sm:max-w-[75%]">
          <div className="rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2.5 whitespace-pre-wrap break-words text-white shadow-sm">
            {message.content}
          </div>
          <div className="mt-1 text-right text-[11px] text-slate-400">{formatTime(message.createdAt)}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-end gap-3">
      <BrandMark className="mb-5 h-7 w-7 shrink-0" />
      <div className="max-w-[85%] sm:max-w-[75%]">
        <div className="prose-chat rounded-2xl rounded-bl-sm bg-white px-4 py-2.5 break-words text-slate-800 shadow-sm ring-1 ring-slate-200">
          <Markdown
            components={{
              a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
            }}
          >
            {message.content}
          </Markdown>
        </div>
        <div className="mt-1 text-[11px] text-slate-400">{formatTime(message.createdAt)}</div>
      </div>
    </div>
  );
}
