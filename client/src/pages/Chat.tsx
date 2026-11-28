import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { AxiosError } from "axios";
import { useAuth } from "../auth/AuthContext";
import * as chatApi from "../api/chat";
import { errorMessage } from "../api/client";
import type { Conversation, Message } from "../api/types";
import { Sidebar } from "../components/Sidebar";
import { MessageBubble } from "../components/MessageBubble";
import { TypingIndicator } from "../components/TypingIndicator";
import { Composer } from "../components/Composer";
import { BrandMark } from "../components/Brand";

const SUGGESTIONS = [
  "What services does Virallens offer?",
  "How much does the Growth plan cost?",
  "How does onboarding work?",
  "Can I get a refund if I cancel?",
];

const NEW = "new";

export function ChatPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  /** Which conversation is waiting for a reply ("new" for an unsaved chat). */
  const [pendingFor, setPendingFor] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const activeKey = conversationId ?? NEW;
  const activeKeyRef = useRef(activeKey);
  activeKeyRef.current = activeKey;
  /** Set right after a new conversation is created, so we don't refetch what we already have. */
  const skipLoadRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatApi
      .listConversations()
      .then(setConversations)
      .catch(() => setConversations([]))
      .finally(() => setListLoading(false));
  }, []);

  useEffect(() => {
    setSendError(null);
    setThreadError(null);
    if (!conversationId) {
      setMessages([]);
      return;
    }
    if (skipLoadRef.current === conversationId) {
      skipLoadRef.current = null;
      return;
    }
    let cancelled = false;
    setThreadLoading(true);
    setMessages([]);
    chatApi
      .getConversation(conversationId)
      .then((data) => !cancelled && setMessages(data.messages))
      .catch((err) => {
        if (cancelled) return;
        const notFound = err instanceof AxiosError && err.response?.status === 404;
        setThreadError(notFound ? "This conversation doesn't exist or was deleted." : errorMessage(err));
      })
      .finally(() => !cancelled && setThreadLoading(false));
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  const isPendingHere = pendingFor === activeKey;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isPendingHere]);

  const send = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (!content || pendingFor) return;
      const targetKey = activeKeyRef.current;
      const targetId = targetKey === NEW ? undefined : targetKey;

      const optimistic: Message = {
        id: `temp-${Date.now()}`,
        role: "user",
        content,
        createdAt: new Date().toISOString(),
      };
      setDraft("");
      setSendError(null);
      setMessages((m) => [...m, optimistic]);
      setPendingFor(targetKey);

      try {
        const res = await chatApi.sendMessage(content, targetId);
        setConversations((list) => [res.conversation, ...list.filter((c) => c.id !== res.conversation.id)]);
        if (activeKeyRef.current === targetKey) {
          setMessages((m) => [...m.filter((x) => x.id !== optimistic.id), ...res.messages]);
          if (!targetId) {
            skipLoadRef.current = res.conversation.id;
            navigate(`/chat/${res.conversation.id}`);
          }
        }
      } catch (err) {
        if (activeKeyRef.current === targetKey) {
          setMessages((m) => m.filter((x) => x.id !== optimistic.id));
          setDraft(content);
          setSendError(errorMessage(err));
        }
      } finally {
        setPendingFor(null);
      }
    },
    [navigate, pendingFor],
  );

  async function handleDelete(id: string) {
    try {
      await chatApi.deleteConversation(id);
      setConversations((list) => list.filter((c) => c.id !== id));
      if (id === conversationId) navigate("/chat");
    } catch (err) {
      setSendError(errorMessage(err, "Couldn't delete that conversation."));
    }
  }

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  function newChat() {
    setSidebarOpen(false);
    navigate("/chat");
  }

  const activeTitle = conversations.find((c) => c.id === conversationId)?.title ?? "New conversation";
  const showEmptyState = !conversationId && messages.length === 0 && !isPendingHere;

  return (
    <div className="flex h-full">
      {/* Sidebar: fixed on desktop, slide-over on mobile */}
      <aside className="hidden w-72 shrink-0 border-r border-slate-200 md:block">
        <Sidebar
          user={user!}
          conversations={conversations}
          loading={listLoading}
          activeId={conversationId}
          onNewChat={newChat}
          onDelete={handleDelete}
          onLogout={handleLogout}
          onNavigate={() => setSidebarOpen(false)}
        />
      </aside>
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setSidebarOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[85%] max-w-xs shadow-xl">
            <Sidebar
              user={user!}
              conversations={conversations}
              loading={listLoading}
              activeId={conversationId}
              onNewChat={newChat}
              onDelete={handleDelete}
              onLogout={handleLogout}
              onNavigate={() => setSidebarOpen(false)}
            />
          </div>
        </div>
      )}

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur">
          <button
            onClick={() => setSidebarOpen(true)}
            className="-ml-1 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 md:hidden"
            aria-label="Open conversations"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
            </svg>
          </button>
          <h2 className="truncate text-sm font-medium text-slate-700">{activeTitle}</h2>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-emerald-600">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Online
          </span>
        </header>

        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
            {showEmptyState && (
              <div className="flex flex-col items-center pt-10 text-center sm:pt-20">
                <BrandMark className="h-14 w-14" />
                <h1 className="mt-4 text-2xl font-semibold tracking-tight">
                  Hi {user?.name.split(" ")[0]}, how can we help?
                </h1>
                <p className="mt-2 max-w-md text-sm text-slate-500">
                  Ask about our marketing services, packages, onboarding, reports or billing. I'm an AI
                  assistant and can loop in the team when needed.
                </p>
                <div className="mt-8 grid w-full max-w-xl gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => send(s)}
                      className="rounded-xl bg-white px-4 py-3 text-left text-sm text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:ring-indigo-300 hover:text-indigo-700"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {threadLoading && (
              <div className="space-y-4">
                {[60, 40, 70].map((w, i) => (
                  <div key={i} className={`flex ${i % 2 ? "justify-end" : ""}`}>
                    <div className="h-12 animate-pulse rounded-2xl bg-slate-200" style={{ width: `${w}%` }} />
                  </div>
                ))}
              </div>
            )}

            {threadError && (
              <div className="rounded-xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
                <p className="text-sm text-slate-600">{threadError}</p>
                <button onClick={newChat} className="mt-3 text-sm font-medium text-indigo-600 hover:underline">
                  Start a new chat
                </button>
              </div>
            )}

            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} />
            ))}
            {isPendingHere && <TypingIndicator />}
            <div ref={bottomRef} />
          </div>
        </div>

        <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-4 pt-3 pb-4">
          <div className="mx-auto max-w-3xl">
            {sendError && (
              <div role="alert" className="mb-2 flex items-center justify-between rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
                <span>{sendError}</span>
                <button onClick={() => setSendError(null)} className="ml-3 text-red-500 hover:text-red-700" aria-label="Dismiss">
                  ✕
                </button>
              </div>
            )}
            {!threadError && (
              <Composer value={draft} onChange={setDraft} onSend={() => send(draft)} disabled={pendingFor !== null} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
