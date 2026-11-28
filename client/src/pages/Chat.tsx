import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { AxiosError } from "axios";
import { CalendarCheck, IndianRupee, Megaphone, PanelLeftOpen, ReceiptText, SquarePen, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import * as chatApi from "../api/chat";
import { errorMessage } from "../api/client";
import type { Conversation, Message } from "../api/types";
import { Sidebar } from "../components/Sidebar";
import { MessageBubble } from "../components/MessageBubble";
import { TypingIndicator } from "../components/TypingIndicator";
import { Composer } from "../components/Composer";
import { BrandMark } from "../components/Brand";
import { Disclaimer } from "../components/Disclaimer";

const SUGGESTIONS = [
  { icon: Megaphone, label: "Services", prompt: "What services does Virallens offer?" },
  { icon: IndianRupee, label: "Pricing", prompt: "How much does the Growth plan cost, and what's included?" },
  { icon: CalendarCheck, label: "Onboarding", prompt: "How does onboarding work, step by step?" },
  { icon: ReceiptText, label: "Billing", prompt: "Can I get a refund if I cancel?" },
];

const PLACEHOLDERS = [
  "How can we help?",
  "Ask about SEO, social, or paid ads…",
  "What's the minimum contract length?",
  "How often will I get reports?",
];

const NEW = "new";
const SIDEBAR_KEY = "va.sidebarCollapsed";

function greeting(name: string) {
  const h = new Date().getHours();
  const part = h < 5 ? "Burning the midnight oil" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  return `${part}, ${name}`;
}

function readCollapsed() {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === "1";
  } catch {
    return false;
  }
}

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  /** The assistant reply that just arrived — revealed progressively, Claude-style. */
  const [streamingId, setStreamingId] = useState<string | null>(null);

  const activeKey = conversationId ?? NEW;
  const activeKeyRef = useRef(activeKey);
  activeKeyRef.current = activeKey;
  /** Set right after a new conversation is created, so we don't refetch what we already have. */
  const skipLoadRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0");
    } catch {
      /* storage can be unavailable; the toggle still works for this visit */
    }
  }, [collapsed]);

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
  const showEmptyState = !conversationId && messages.length === 0 && !isPendingHere;

  // Rotate example prompts in the composer while the chat is empty and untouched.
  useEffect(() => {
    if (!showEmptyState || draft) return;
    const t = setInterval(() => setPlaceholderIndex((i) => (i + 1) % PLACEHOLDERS.length), 3500);
    return () => clearInterval(t);
  }, [showEmptyState, draft]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isPendingHere]);

  // While a reply streams in, keep it in view — unless the user has scrolled up to read.
  const followStream = useCallback(() => {
    const scroller = bottomRef.current?.closest(".overflow-y-auto");
    if (!scroller) return;
    const nearBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 160;
    if (nearBottom) scroller.scrollTop = scroller.scrollHeight;
  }, []);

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
          setStreamingId(res.messages[1].id);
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
    setMobileOpen(false);
    navigate("/chat");
  }

  const firstName = user?.name.trim().split(/\s+/)[0] ?? "there";
  const activeTitle = conversations.find((c) => c.id === conversationId)?.title;

  const sidebarProps = {
    user: user!,
    conversations,
    loading: listLoading,
    activeId: conversationId,
    onNewChat: newChat,
    onDelete: handleDelete,
    onLogout: handleLogout,
    onNavigate: () => setMobileOpen(false),
  };

  const errorBanner = sendError && (
    <div
      role="alert"
      className="animate-fade-up mb-3 flex items-start justify-between gap-3 rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-[13.5px] text-danger"
    >
      <span>{sendError}</span>
      <button onClick={() => setSendError(null)} className="mt-0.5 shrink-0 opacity-70 hover:opacity-100" aria-label="Dismiss">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  return (
    <div className="flex h-full">
      {/* Desktop sidebar (collapsible) */}
      <aside
        className={`hidden shrink-0 overflow-hidden border-r border-line transition-[width] duration-300 ease-out md:block ${
          collapsed ? "w-0 border-r-0" : "w-[264px]"
        }`}
      >
        <div className="h-full w-[264px]">
          <Sidebar {...sidebarProps} onCollapse={() => setCollapsed(true)} />
        </div>
      </aside>

      {/* Mobile slide-over */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <div className="animate-fade-up absolute inset-y-0 left-0 w-[86%] max-w-[300px] shadow-2xl">
            <Sidebar {...sidebarProps} onCollapse={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-1 px-3">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-muted transition hover:bg-hover hover:text-ink md:hidden"
            aria-label="Open sidebar"
          >
            <PanelLeftOpen className="h-[18px] w-[18px]" />
          </button>
          {collapsed && (
            <>
              <button
                onClick={() => setCollapsed(false)}
                className="hidden rounded-lg p-2 text-muted transition hover:bg-hover hover:text-ink md:block"
                aria-label="Open sidebar"
                title="Open sidebar"
              >
                <PanelLeftOpen className="h-[18px] w-[18px]" />
              </button>
              <button
                onClick={newChat}
                className="hidden rounded-lg p-2 text-muted transition hover:bg-hover hover:text-ink md:block"
                aria-label="New chat"
                title="New chat"
              >
                <SquarePen className="h-[18px] w-[18px]" />
              </button>
            </>
          )}
          {activeTitle && (
            <h2 className="ml-2 truncate font-serif text-[15px] text-ink-soft" title={activeTitle}>
              {activeTitle}
            </h2>
          )}
        </header>

        {showEmptyState ? (
          /* ---------- New chat: greeting with the composer front and centre ---------- */
          <div className="flex flex-1 flex-col overflow-y-auto px-4">
            <div className="m-auto w-full max-w-[680px] pb-[8vh]">
              <div className="animate-fade-up flex flex-col items-center text-center">
                <BrandMark className="h-9 w-9 text-ink" state="settle" />
                <h1 className="mt-5 font-serif text-[2rem] leading-tight font-normal tracking-tight text-ink sm:text-[2.6rem]">
                  {greeting(firstName)}
                </h1>
                <p className="mt-2 max-w-md text-[15px] text-muted">
                  I'm the Virallens support assistant. Ask me about services, pricing, onboarding or billing.
                </p>
              </div>

              <div className="animate-fade-up mt-8" style={{ animationDelay: "80ms" }}>
                {errorBanner}
                <Composer
                  value={draft}
                  onChange={setDraft}
                  onSend={() => send(draft)}
                  disabled={pendingFor !== null}
                  placeholder={PLACEHOLDERS[placeholderIndex]}
                />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SUGGESTIONS.map(({ icon: Icon, label, prompt }, i) => (
                  <button
                    key={label}
                    onClick={() => send(prompt)}
                    title={prompt}
                    className="group animate-fade-up flex items-center gap-2 rounded-xl border border-line bg-card/60 px-3 py-2.5 text-left text-[13.5px] text-ink-soft transition duration-200 hover:-translate-y-0.5 hover:border-accent/40 hover:bg-card hover:text-ink hover:shadow-[0_6px_18px_-10px_rgba(27,107,100,0.45)]"
                    style={{ animationDelay: `${140 + i * 50}ms` }}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-accent transition group-hover:scale-110" />
                    {label}
                  </button>
                ))}
              </div>

              <Disclaimer className="mt-6 text-center" />
            </div>
          </div>
        ) : (
          /* ---------- Conversation ---------- */
          <>
            <div className="flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-[720px] space-y-7 px-4 pt-4 pb-10 sm:px-6">
                {threadLoading && (
                  <div className="space-y-6">
                    {[55, 85, 40].map((w, i) => (
                      <div key={i} className={`flex ${i % 2 === 0 ? "justify-end" : ""}`}>
                        <div className="h-10 animate-pulse rounded-2xl bg-hover" style={{ width: `${w}%` }} />
                      </div>
                    ))}
                  </div>
                )}

                {threadError && (
                  <div className="animate-fade-up mt-16 text-center">
                    <p className="font-serif text-xl text-ink">Nothing to see here</p>
                    <p className="mt-1 text-sm text-muted">{threadError}</p>
                    <button
                      onClick={newChat}
                      className="mt-5 rounded-lg bg-ink px-4 py-2 text-sm font-medium text-on-ink transition hover:opacity-90"
                    >
                      Start a new chat
                    </button>
                  </div>
                )}

                {messages.map((m) => (
                  <MessageBubble
                    key={m.id}
                    message={m}
                    stream={m.id === streamingId}
                    onStreamTick={m.id === streamingId ? followStream : undefined}
                  />
                ))}
                {isPendingHere && <TypingIndicator />}
                <div ref={bottomRef} />
              </div>
            </div>

            {!threadError && (
              <div className="shrink-0 bg-gradient-to-t from-paper via-paper to-paper/0 px-4 pt-2 pb-3 sm:px-6">
                <div className="mx-auto w-full max-w-[720px]">
                  {errorBanner}
                  <Composer
                    value={draft}
                    onChange={setDraft}
                    onSend={() => send(draft)}
                    disabled={pendingFor !== null}
                    placeholder="Reply to Virallens Assist…"
                  />
                  <Disclaimer className="mt-2 text-center" />
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
