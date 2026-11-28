import { useState } from "react";
import { Link } from "react-router";
import { LogOut, PanelLeftClose, SquarePen, Trash2 } from "lucide-react";
import type { Conversation, User } from "../api/types";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";

interface Props {
  user: User;
  conversations: Conversation[];
  loading: boolean;
  activeId?: string;
  onNewChat: () => void;
  onDelete: (id: string) => Promise<void>;
  onLogout: () => void;
  onNavigate: () => void;
  onCollapse: () => void;
}

function groupLabel(iso: string) {
  const date = new Date(iso);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const days = Math.floor((startOfToday.getTime() - date.getTime()) / 86_400_000) + 1;
  if (date >= startOfToday) return "Today";
  if (days <= 1) return "Yesterday";
  if (days <= 7) return "Previous 7 days";
  if (days <= 30) return "Previous 30 days";
  return "Older";
}

export function Sidebar({
  user,
  conversations,
  loading,
  activeId,
  onNewChat,
  onDelete,
  onLogout,
  onNavigate,
  onCollapse,
}: Props) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const groups = conversations.reduce<{ label: string; items: Conversation[] }[]>((acc, c) => {
    const label = groupLabel(c.updatedAt);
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
    <div className="flex h-full flex-col bg-sidebar">
      <div className="flex h-14 items-center justify-between px-4">
        <Brand />
        <button
          onClick={onCollapse}
          className="rounded-lg p-1.5 text-muted transition hover:bg-hover hover:text-ink"
          aria-label="Close sidebar"
          title="Close sidebar"
        >
          <PanelLeftClose className="h-[18px] w-[18px]" />
        </button>
      </div>

      <div className="px-2.5 pt-1 pb-3">
        <button
          onClick={onNewChat}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-ink transition hover:bg-hover"
        >
          <SquarePen className="h-4 w-4 text-accent" />
          New chat
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 pb-4" aria-label="Past conversations">
        {loading && (
          <div className="space-y-1.5 px-1 pt-2">
            {[80, 65, 72, 55].map((w) => (
              <div key={w} className="h-7 animate-pulse rounded-md bg-hover" style={{ width: `${w}%` }} />
            ))}
          </div>
        )}
        {!loading && conversations.length === 0 && (
          <p className="px-2.5 pt-2 text-[13px] leading-relaxed text-muted">
            Your conversations will appear here.
          </p>
        )}
        {groups.map((group) => (
          <section key={group.label} className="mb-4">
            <h3 className="px-2.5 pb-1 text-xs font-medium text-muted">{group.label}</h3>
            <ul>
              {group.items.map((c) => {
                const active = c.id === activeId;
                if (confirmId === c.id) {
                  return (
                    <li
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-danger-soft px-2.5 py-1.5 text-[13px]"
                    >
                      <span className="text-danger">Delete chat?</span>
                      <span className="flex gap-1">
                        <button
                          onClick={() => confirmDelete(c.id)}
                          disabled={deletingId === c.id}
                          className="rounded-md bg-danger px-2 py-0.5 text-xs font-medium text-white disabled:opacity-60"
                        >
                          {deletingId === c.id ? "Deleting…" : "Delete"}
                        </button>
                        <button
                          onClick={() => setConfirmId(null)}
                          className="rounded-md px-2 py-0.5 text-xs text-muted hover:text-ink"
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
                      title={c.title}
                      className={`block truncate rounded-lg py-1.5 pr-8 pl-2.5 text-[13.5px] transition ${
                        active ? "bg-hover text-ink" : "text-ink-soft hover:bg-hover/70"
                      }`}
                    >
                      {c.title}
                    </Link>
                    <button
                      onClick={() => setConfirmId(c.id)}
                      aria-label={`Delete conversation "${c.title}"`}
                      className="absolute top-1/2 right-1 -translate-y-1/2 rounded-md p-1 text-faint transition hover:text-danger focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>

      <div className="border-t border-line p-2.5">
        <div className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink font-serif text-sm text-on-ink">
            {user.name.trim().charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[13.5px] font-medium text-ink">{user.name}</div>
            <div className="truncate text-xs text-muted">{user.email}</div>
          </div>
          <ThemeToggle />
          <button
            onClick={onLogout}
            className="rounded-lg p-1.5 text-muted transition hover:bg-hover hover:text-ink"
            aria-label="Log out"
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
