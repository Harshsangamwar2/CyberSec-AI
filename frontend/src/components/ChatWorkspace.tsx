import React, { useCallback, useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  api,
  type ChatMessage,
  type ChatSettings,
  type CitationItem,
  type ConversationSummary,
  type DocumentItem,
  type HealthInfo,
  streamChatMessage,
  uploadDocumentFile,
} from "@/lib/api";
import MarkdownRenderer from "@/components/MarkdownRenderer";
import DocumentsModal from "@/components/DocumentsModal";
import SettingsModal from "@/components/SettingsModal";
import {
  AlertTriangleIcon,
  ChevronDownIcon,
  FileTextIcon,
  GlobeIcon,
  LogOutIcon,
  MenuIcon,
  MessageIcon,
  PaperclipIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  SettingsIcon,
  ShieldIcon,
  StopIcon,
  TrashIcon,
  XIcon,
} from "@/components/Icons";

const SETTINGS_KEY = "cybersec_rag_settings_v1";

const DEFAULT_SETTINGS: ChatSettings = {
  model: "",
  topK: 4,
  temperature: 0.2,
  strictSecurity: true,
  useRag: true,
};

const STARTER_PROMPTS = [
  {
    title: "Explain SQL Injection",
    prompt: "Explain SQL Injection with a vulnerable vs parameterized Python code example.",
  },
  {
    title: "Python decorators",
    prompt: "Explain Python decorators with a practical security logging example.",
  },
  {
    title: "Digital evidence acquisition",
    prompt: "Explain digital evidence acquisition and chain of custody in digital forensics.",
  },
  {
    title: "CVE triage playbook",
    prompt: "How should I triage a newly disclosed critical CVE in production?",
  },
];

interface ChatWorkspaceProps {
  userEmail: string;
  isLocalMode: boolean;
  onSignOut: () => void;
}

function CitationList({ citations }: { citations: CitationItem[] }) {
  const [expanded, setExpanded] = useState(false);
  if (!citations.length) return null;

  return (
    <div className="mt-3 pt-2.5 border-t border-white/10">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#b4b4b4] hover:text-[#ececec] transition-colors"
      >
        <FileTextIcon className="w-3.5 h-3.5" />
        <span>
          {citations.length} source{citations.length === 1 ? "" : "s"}
        </span>
        <ChevronDownIcon
          className={`w-3.5 h-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {citations.map((c) => (
          <button
            key={`${c.chunk_id}-${c.index}`}
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#2f2f2f] border border-white/10 hover:border-white/25 text-xs text-[#d4d4d4] max-w-full transition-colors"
          >
            <span className="text-[#ececec] font-semibold">[{c.index}]</span>
            <span className="truncate max-w-[200px]">{c.title}</span>
            <span className="text-[10px] text-[#8e8e8e]">{Math.round(c.score * 100)}%</span>
          </button>
        ))}
      </div>

      {expanded && (
        <div className="mt-2.5 space-y-2">
          {citations.map((c) => (
            <div
              key={`detail-${c.chunk_id}-${c.index}`}
              className="rounded-xl bg-[#1b1b1b] border border-white/10 p-3 text-xs space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium text-[#ececec]">
                  <span className="mr-1.5 text-[#b4b4b4]">[{c.index}]</span>
                  {c.title}
                </div>
                <span className="text-[11px] text-[#8e8e8e]">
                  Chunk {c.chunk_index + 1}/{c.total_chunks} · {Math.round(c.score * 100)}% match
                </span>
              </div>
              <p className="text-[#b4b4b4] leading-relaxed whitespace-pre-wrap">{c.snippet}</p>
              {c.source_url && (
                <a
                  href={c.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-[#ececec] underline underline-offset-2 hover:text-white pt-0.5 break-all"
                >
                  {c.source_url}
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ChatWorkspace({
  userEmail,
  isLocalMode,
  onSignOut,
}: ChatWorkspaceProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);

  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [waitingFirstToken, setWaitingFirstToken] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const [settings, setSettings] = useState<ChatSettings>(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_KEY);
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const attachRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const showToast = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 4000);
  };

  const updateSettings = (next: ChatSettings) => {
    setSettings(next);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  };

  const refreshHealth = useCallback(async () => {
    try {
      const { data } = await api.get<HealthInfo>("/health");
      setHealth(data);
      if (data.ollama.active_model && !settings.model) {
        setSettings((prev) => {
          if (prev.model) return prev;
          return { ...prev, model: data.ollama.active_model || "" };
        });
      }
    } catch {
      setHealth(null);
    }
  }, [settings.model]);

  const refreshConversations = useCallback(async () => {
    try {
      const { data } = await api.get<{ conversations: ConversationSummary[] }>("/conversations");
      setConversations(data.conversations ?? []);
    } catch {
      // Backend momentarily offline
    }
  }, []);

  const refreshDocuments = useCallback(async () => {
    try {
      const { data } = await api.get<{ documents: DocumentItem[] }>("/documents");
      setDocuments(data.documents ?? []);
    } catch {
      // Ignore transient error
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
    void refreshConversations();
    void refreshDocuments();
  }, [refreshHealth, refreshConversations, refreshDocuments]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, waitingFirstToken]);

  const handleNewChat = () => {
    if (streaming) abortRef.current?.abort();
    setActiveConvId(null);
    setMessages([]);
    setSidebarOpen(false);
    textareaRef.current?.focus();
  };

  const handleSelectConversation = async (convId: string) => {
    if (streaming) abortRef.current?.abort();
    try {
      const { data } = await api.get<{
        conversation: { id: string; messages: ChatMessage[] };
      }>(`/conversations/${convId}`);
      setActiveConvId(convId);
      setMessages(data.conversation.messages ?? []);
      setSidebarOpen(false);
    } catch {
      showToast(false, "Failed to load conversation history.");
    }
  };

  const handleDeleteConversation = async (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    try {
      await api.delete(`/conversations/${convId}`);
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
      await refreshConversations();
    } catch {
      showToast(false, "Failed to delete conversation.");
    }
  };

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const doc = await uploadDocumentFile(file);
      await refreshDocuments();
      await refreshHealth();
      showToast(true, `Indexed "${doc.title}" (${doc.chunk_count ?? 1} chunks).`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "File upload failed.";
      showToast(false, msg);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setStreaming(false);
    setWaitingFirstToken(false);
  };

  const handleSend = async (overridePrompt?: string) => {
    const prompt = (overridePrompt ?? input).trim();
    if (!prompt || streaming) return;

    const tempUserId = `u-${Date.now()}`;
    const tempAsstId = `a-${Date.now()}`;

    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    setMessages((prev) => [
      ...prev,
      { id: tempUserId, role: "user", content: prompt },
      { id: tempAsstId, role: "assistant", content: "", citations: [], security: {} },
    ]);
    setStreaming(true);
    setWaitingFirstToken(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamChatMessage(
        {
          message: prompt,
          conversation_id: activeConvId,
          model: settings.model || null,
          top_k: settings.topK,
          temperature: settings.temperature,
          strict_security: settings.strictSecurity,
          use_rag: settings.useRag,
        },
        {
          onMeta: (meta) => {
            setActiveConvId(meta.conversation_id);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAsstId
                  ? {
                      ...m,
                      citations: meta.citations,
                      security: meta.security,
                      provider: meta.provider,
                    }
                  : m
              )
            );
          },
          onToken: (tok) => {
            setWaitingFirstToken(false);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAsstId ? { ...m, content: m.content + tok } : m
              )
            );
          },
          onDone: (done) => {
            setWaitingFirstToken(false);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAsstId
                  ? { ...m, id: done.message_id, content: done.content, provider: done.provider }
                  : m
              )
            );
            void refreshConversations();
            void refreshHealth();
          },
          onError: (errMsg) => {
            setWaitingFirstToken(false);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAsstId ? { ...m, content: `Error: ${errMsg}` } : m
              )
            );
          },
        },
        controller.signal
      );
    } catch (err: unknown) {
      if ((err as { name?: string })?.name !== "AbortError") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAsstId
              ? {
                  ...m,
                  content:
                    "Could not reach the CyberSec-RAG backend API. Make sure the FastAPI server is running.",
                }
              : m
          )
        );
      }
    } finally {
      setStreaming(false);
      setWaitingFirstToken(false);
      abortRef.current = null;
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const activeModelLabel = health?.ollama.online
    ? settings.model || health.ollama.active_model || "Ollama"
    : "Local Ollama fallback";

  return (
    <div className="h-screen w-full flex bg-[#212121] text-[#ececec] overflow-hidden">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar — exact ChatGPT #171717 charcoal */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-[260px] bg-[#171717] flex flex-col transform transition-transform duration-200 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="p-2.5 flex items-center justify-between">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex-1 flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-[#212121] text-sm font-medium text-[#ececec] transition-colors"
          >
            <PlusIcon className="w-4 h-4" />
            <span>New chat</span>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="md:hidden p-2 rounded-lg text-[#b4b4b4] hover:text-white"
            aria-label="Close sidebar"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Chat History */}
        <div className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5">
          {conversations.length > 0 && (
            <div className="px-2.5 pt-2 pb-1 text-[11px] font-medium text-[#8e8e8e]">
              Chats
            </div>
          )}
          {conversations.length === 0 ? (
            <div className="px-3 py-4 text-xs text-[#737373]">No chats yet.</div>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => void handleSelectConversation(conv.id)}
                className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-sm cursor-pointer transition-colors ${
                  activeConvId === conv.id
                    ? "bg-[#212121] text-[#ececec]"
                    : "text-[#d4d4d4] hover:bg-[#212121]"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MessageIcon className="w-3.5 h-3.5 shrink-0 text-[#8e8e8e]" />
                  <span className="truncate text-[13.5px]">{conv.title}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => void handleDeleteConversation(e, conv.id)}
                  title="Delete chat"
                  className="opacity-0 group-hover:opacity-100 p-1 rounded text-[#8e8e8e] hover:text-red-400 transition-opacity"
                >
                  <TrashIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Bottom Sidebar Controls */}
        <div className="p-2 border-t border-white/10 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setDocsOpen(true);
              setSidebarOpen(false);
            }}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm text-[#d4d4d4] hover:bg-[#212121] hover:text-white transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <FileTextIcon className="w-4 h-4 text-[#b4b4b4]" />
              Uploaded Documents
            </span>
            <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#2f2f2f] text-[#b4b4b4]">
              {documents.length}
            </span>
          </button>

          <NavLink
            to="/cve"
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-[#d4d4d4] hover:bg-[#212121] hover:text-white transition-colors"
          >
            <SearchIcon className="w-4 h-4 text-[#b4b4b4]" />
            <span>CVE Search</span>
          </NavLink>

          <NavLink
            to="/sources"
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-[#d4d4d4] hover:bg-[#212121] hover:text-white transition-colors"
          >
            <GlobeIcon className="w-4 h-4 text-[#b4b4b4]" />
            <span>Sources</span>
          </NavLink>

          <button
            type="button"
            onClick={() => {
              setSettingsOpen(true);
              setSidebarOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-[#d4d4d4] hover:bg-[#212121] hover:text-white transition-colors"
          >
            <SettingsIcon className="w-4 h-4 text-[#b4b4b4]" />
            <span>Settings</span>
          </button>

          <div className="mt-1.5 pt-2 border-t border-white/10 px-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs text-[#ececec] truncate" title={userEmail}>
                {userEmail}
              </div>
              <div className="text-[11px] text-[#8e8e8e]">
                {isLocalMode ? "Local mode" : "Supabase auth"}
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              className="p-1.5 rounded-lg text-[#8e8e8e] hover:text-white hover:bg-[#212121]"
            >
              <LogOutIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Chat Area — exact ChatGPT #212121 dark gray */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Top Bar */}
        <header className="h-14 px-3 sm:px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="md:hidden p-2 rounded-lg text-[#b4b4b4] hover:text-white hover:bg-[#2f2f2f]"
              aria-label="Open menu"
            >
              <MenuIcon />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-[#2f2f2f] text-[15px] font-semibold text-[#ececec] transition-colors"
            >
              <span>CyberSec-RAG</span>
              <span className="text-xs font-normal text-[#8e8e8e] hidden sm:inline">
                {activeModelLabel}
              </span>
              <ChevronDownIcon className="w-4 h-4 text-[#8e8e8e]" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setDocsOpen(true)}
            className="px-2.5 py-1 rounded-full bg-[#2f2f2f] hover:bg-[#3a3a3a] text-xs text-[#d4d4d4] transition-colors"
          >
            {health?.retrieval.chunks ?? 0} chunks
          </button>
        </header>

        {/* Toast */}
        {toast && (
          <div className="fixed top-16 right-4 z-50 max-w-sm">
            <div
              className={`px-4 py-2.5 rounded-xl text-xs font-medium shadow-xl border ${
                toast.ok
                  ? "bg-[#262626] border-white/15 text-[#ececec]"
                  : "bg-[#2f1d1d] border-red-500/40 text-red-200"
              }`}
            >
              {toast.text}
            </div>
          </div>
        )}

        {/* Messages / Clean ChatGPT Welcome Screen (NO image/icon above title) */}
        <div className="flex-1 overflow-y-auto px-4">
          <div className="max-w-[760px] mx-auto w-full h-full">
            {messages.length === 0 ? (
              <div className="min-h-[68vh] flex flex-col items-center justify-center text-center py-8">
                <h1 className="text-2xl sm:text-3xl font-semibold text-[#ececec] tracking-tight">
                  CyberSec-RAG Assistant
                </h1>
                <p className="text-sm text-[#9e9e9e] mt-2 max-w-md">
                  Specialized in Cybersecurity, Computer Science, Digital Forensics, Data Science, AI/ML &amp; Threat Intelligence.
                </p>

                <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl text-left">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => void handleSend(item.prompt)}
                      className="px-4 py-3 rounded-2xl bg-[#2a2a2a] hover:bg-[#333333] border border-white/[0.06] transition-colors text-left"
                    >
                      <div className="text-[13.5px] font-medium text-[#ececec]">{item.title}</div>
                      <div className="text-xs text-[#9e9e9e] mt-0.5 line-clamp-1">{item.prompt}</div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6 py-4 pb-10">
                {messages.map((msg, idx) => {
                  const isLastStreaming =
                    streaming && idx === messages.length - 1 && msg.role === "assistant";
                  const sec = msg.security;
                  const showSecBanner =
                    sec &&
                    (sec.blocked ||
                      (sec.flags && sec.flags.length > 0) ||
                      (sec.context_flags && sec.context_flags.length > 0));

                  if (msg.role === "user") {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[78%] rounded-3xl bg-[#2f2f2f] px-5 py-2.5 text-[15px] text-[#ececec] whitespace-pre-wrap leading-relaxed">
                          {msg.content}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className="flex items-start gap-3.5">
                      <div className="h-7 w-7 rounded-full bg-[#2f2f2f] border border-white/10 flex items-center justify-center text-[#ececec] shrink-0 mt-0.5">
                        <ShieldIcon className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        {showSecBanner && (
                          <div
                            className={`mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border ${
                              sec?.blocked
                                ? "bg-[#2f1d1d] border-red-500/35 text-red-200"
                                : "bg-[#2f291c] border-amber-500/35 text-amber-200"
                            }`}
                          >
                            <AlertTriangleIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {sec?.blocked
                                ? "Prompt-Injection Blocked"
                                : `Guardrail: ${[
                                    ...(sec?.flags ?? []),
                                    ...(sec?.context_flags ?? []),
                                  ].join(", ")}`}
                            </span>
                          </div>
                        )}

                        {isLastStreaming && waitingFirstToken && !msg.content ? (
                          <div className="flex items-center gap-2 py-2 text-sm text-[#9e9e9e]">
                            <span className="inline-flex gap-1">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#b4b4b4] animate-bounce [animation-delay:-0.3s]" />
                              <span className="h-1.5 w-1.5 rounded-full bg-[#b4b4b4] animate-bounce [animation-delay:-0.15s]" />
                              <span className="h-1.5 w-1.5 rounded-full bg-[#b4b4b4] animate-bounce" />
                            </span>
                          </div>
                        ) : (
                          <div className={isLastStreaming ? "streaming-cursor" : ""}>
                            <MarkdownRenderer content={msg.content} />
                          </div>
                        )}

                        {msg.citations && msg.citations.length > 0 && (
                          <CitationList citations={msg.citations} />
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
            )}
          </div>
        </div>

        {/* Fixed Bottom Composer — exact ChatGPT #2f2f2f pill */}
        <div className="shrink-0 px-4 pb-3 pt-2 bg-[#212121]">
          <div className="max-w-[760px] mx-auto">
            <div className="rounded-[26px] bg-[#2f2f2f] border border-white/[0.08] focus-within:border-white/20 transition-colors px-3 py-2 flex items-end gap-2 shadow-lg">
              <input
                ref={attachRef}
                type="file"
                accept=".txt,.md,.markdown,.json,.csv,.log,.yaml,.yml,.xml,.html,.htm,.pdf"
                className="hidden"
                onChange={handleAttachFile}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => attachRef.current?.click()}
                title="Upload cybersecurity or CS document"
                className="p-2 rounded-full text-[#b4b4b4] hover:text-white hover:bg-[#3f3f3f] disabled:opacity-40 transition-colors shrink-0"
              >
                <PaperclipIcon className="w-5 h-5" />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                placeholder={uploading ? "Indexing document..." : "Ask anything in cybersecurity, CS, forensics, or AI/ML"}
                className="flex-1 bg-transparent resize-none text-[15px] text-[#ececec] placeholder-[#9e9e9e] focus:outline-none py-1.5 max-h-[180px]"
              />

              {streaming ? (
                <button
                  type="button"
                  onClick={handleStop}
                  title="Stop generating"
                  className="h-9 w-9 rounded-full bg-white hover:bg-gray-200 text-[#171717] flex items-center justify-center transition-colors shrink-0"
                >
                  <StopIcon className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!input.trim()}
                  onClick={() => void handleSend()}
                  title="Send message"
                  className="h-9 w-9 rounded-full bg-white hover:bg-gray-200 disabled:bg-[#4a4a4a] disabled:text-[#212121] text-[#171717] flex items-center justify-center transition-colors shrink-0"
                >
                  <SendIcon className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="mt-2 text-center text-[11px] text-[#8e8e8e]">
              CyberSec-RAG only answers cybersecurity, CS, forensics, data science, AI/ML &amp; threat-intel queries.
            </div>
          </div>
        </div>
      </div>

      {/* Drawers / Modals */}
      <DocumentsModal
        open={docsOpen}
        onClose={() => setDocsOpen(false)}
        documents={documents}
        onRefresh={async () => {
          await refreshDocuments();
          await refreshHealth();
        }}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={updateSettings}
        health={health}
        onRefreshHealth={() => void refreshHealth()}
      />
    </div>
  );
}
