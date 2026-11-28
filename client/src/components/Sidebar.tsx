import { useState } from "react";
import { Link } from "react-router";
import type { Conversation, User } from "../api/types";
import { Brand } from "./Brand";
import { Disclaimer } from "./Disclaimer";

interface Props {
  user: User;
  conversations: Conversation[];
  loading: boolean;
  activeId?: string;
  onNewChat: () => void;
  onDelete: (id: string) => Promise<void>;
  onLogout: () => void;
  onNavigate: () => void;
}

function relativeDay(iso: string) {
  const date = new Date(iso);
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days < 1 && new Date().getDate() === date.getDate()) return "Today";
  if (days < 2) return "Yesterday";
  if (days < 7) return "Previous 7 days";
  return "Older";
}

export function Sidebar({ user, conversations, loading, activeId, onNewChat, onDelete, onLogout, onNavigate }: Props) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const groups = conversations.reduce<{ label: string; items: Conversation[] }[]>((acc, c) => {
    const label = relativeDay(c.updatedAt);
    const group = acc.find((g) => g.label === label);
    if (group) group.items.push(c);
    else acc.push({ label, items: [c] });
    return acc;
  }, []);

  async function confirmDelete(id: string) {
    setDeletingId(id);
    try {
      await onDelete(id);
    } finally {
      setDeletingId(null);
      setConfirmId(null);
    }
  }

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="border-b border-slate-200 p-4">
        <Brand />
        <button
          onClick={onNewChat}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5}>
            <path d="M12 5v14M5 12h14" strokeLinecap="round" />
          </svg>
          New chat
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Past conversations">
        {loading && (
          <div className="space-y-2 px-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-9 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        )}
        {!loading && conversations.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-slate-400">
            No conversations yet. Ask your first question to get started.
          </p>
        )}
        {groups.map((group) => (
          <div key={group.label} className="mb-3">
            <div className="px-3 pb-1 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
              {group.label}
            </div>
            <ul className="space-y-0.5">
              {group.items.map((c) => {
                const active = c.id === activeId;
                if (confirmId === c.id) {
                  return (
                    <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm">
                      <span className="text-red-700">Delete this chat?</span>
                      <span className="flex gap-1">
                        <button
                          onClick={() => confirmDelete(c.id)}
                          disabled={deletingId === c.id}
                          className="rounded-md bg-red-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                        >
                          {deletingId === c.id ? "…" : "Delete"}
                        </button>
                        <button
                          onClick={() => setConfirmId(null)}
                          className="rounded-md px-2 py-0.5 text-xs text-slate-600 hover:bg-white"
                        >
                          Cancel
                        </button>
                      </span>
                    </li>
                  );
                }
                return (
                  <li key={c.id} className="group relative">
                    <Link
                      to={`/chat/${c.id}`}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={`block truncate rounded-lg py-2 pr-9 pl-3 text-sm transition ${
                        active ? "bg-indigo-50 font-medium text-indigo-700" : "text-slate-700 hover:bg-slate-100"
                      }`}
                      title={c.title}
                    >
                      {c.title}
                    </Link>
                    <button
                      onClick={() => setConfirmId(c.id)}
                      aria-label={`Delete conversation "${c.title}"`}
                      className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1.5 text-slate-400 opacity-100 transition hover:bg-white hover:text-red-600 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
                        <path
                          d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-semibold text-slate-700">
            {user.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{user.name}</div>
            <div className="truncate text-xs text-slate-500">{user.email}</div>
          </div>
          <button
            onClick={onLogout}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50"
          >
            Log out
          </button>
        </div>
        <Disclaimer className="mt-3" />
      </div>
    </div>
  );
}
