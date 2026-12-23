import React, { useEffect, useRef, useState } from "react";
import { api, API_BASE_URL } from "@/lib/api";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  backend?: string;
}

const STARTER_PROMPTS = [
  "Explain SQL injection and how to prevent it with parameterized queries.",
  "What are the most critical items in the OWASP Top 10?",
  "How should I triage a newly disclosed critical CVE in production?",
  "Explain the difference between symmetric and asymmetric encryption.",
];

export default function Chat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [healthStatus, setHealthStatus] = useState<"checking" | "online" | "offline">("checking");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    api
      .get("/health")
      .then(() => setHealthStatus("online"))
      .catch(() => setHealthStatus("offline"));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const sendMessage = async (textToSend?: string) => {
    const prompt = (textToSend ?? input).trim();
    if (!prompt || loading) return;

    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: "user",
      content: prompt,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const { data } = await api.post<{ response?: string; provider?: string }>("/chat", {
        message: prompt,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: "assistant",
          content: data.response || "No response returned by backend.",
          backend: data.provider,
        },
      ]);
      setHealthStatus("online");
    } catch {
      setHealthStatus("offline");
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-e`,
          role: "assistant",
          content: `Could not reach the backend API at ${API_BASE_URL}/chat. Make sure the FastAPI server is running on port 8000.`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  return (
    <div className="flex flex-col h-screen max-h-screen">
      <header className="px-6 py-4 border-b border-gray-800 bg-gray-950/90 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">Security Chat</h2>
          <p className="text-xs text-gray-400">Ask cybersecurity questions powered by local backend + Ollama</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              healthStatus === "online"
                ? "bg-emerald-400"
                : healthStatus === "offline"
                  ? "bg-red-400"
                  : "bg-amber-400 animate-pulse"
            }`}
          />
          <span className="text-gray-300">
            API{" "}
            {healthStatus === "online"
              ? "Connected"
              : healthStatus === "offline"
                ? "Offline"
                : "Checking..."}
          </span>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-6">
        <div className="max-w-3xl mx-auto space-y-5">
          {messages.length === 0 ? (
            <div className="pt-8 text-center">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-400 font-bold text-lg mb-4">
                CS
              </div>
              <h3 className="text-2xl font-semibold text-white mb-2">
                What security issue are you investigating?
              </h3>
              <p className="text-sm text-gray-400 mb-8">
                Ask about vulnerabilities, secure coding, incident response, or CVEs.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="p-4 rounded-xl bg-gray-900 border border-gray-800 hover:border-sky-500/50 hover:bg-gray-800/80 text-sm text-gray-200 transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "bg-sky-600 text-white"
                      : "bg-gray-900 border border-gray-800 text-gray-100"
                  }`}
                >
                  {msg.content}
                  {msg.backend && (
                    <div className="mt-2 pt-1.5 border-t border-gray-800 text-[11px] text-gray-400">
                      Source: {msg.backend}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-4 py-3 bg-gray-900 border border-gray-800 text-sm text-gray-400">
                Thinking...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="border-t border-gray-800 bg-gray-950 p-4">
        <div className="max-w-3xl mx-auto flex items-end gap-3">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder="Ask Cybersec a cybersecurity question..."
            className="flex-1 resize-none rounded-xl bg-gray-900 border border-gray-700 px-4 py-3 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent"
          />
          <button
            type="button"
            onClick={() => void sendMessage()}
            disabled={loading || !input.trim()}
            className="px-5 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-gray-950 font-semibold text-sm transition-colors"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
