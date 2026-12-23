import axios from "axios";

// This Vercel deployment is a personal frontend for a backend running on
// the owner's own Windows PC. Other visitors' browsers must never be routed
// to a shared cloud inference service by this deployment.
const isPersonalVercelApp = typeof window !== "undefined" &&
  ["cybersec-rag-harshsangamwar.vercel.app", "cybersec-rag-git-main-harshsangamwar.vercel.app"]
    .includes(window.location.hostname);

export const API_BASE_URL = (
  isPersonalVercelApp
    ? "http://127.0.0.1:8000/api"
    : (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api")
).replace(/\/$/, "");

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    "Content-Type": "application/json",
  },
});

export interface HealthInfo {
  status: string;
  ollama: {
    online: boolean;
    active_model: string | null;
    models: string[];
  };
  retrieval: {
    engine: string;
    vector_db_postgres_listening: boolean;
    documents: number;
    chunks: number;
    conversations: number;
  };
}

export interface CitationItem {
  index: number;
  chunk_id: string;
  document_id: string;
  title: string;
  filename?: string | null;
  source_url?: string | null;
  doc_type?: string | null;
  chunk_index: number;
  total_chunks: number;
  score: number;
  snippet: string;
}

export interface SecurityInfo {
  risk_level?: "none" | "low" | "medium" | "high";
  score?: number;
  blocked?: boolean;
  flags?: string[];
  context_flags?: string[];
  message?: string | null;
}

export interface DocumentItem {
  id: string;
  title: string;
  filename?: string | null;
  source_url?: string | null;
  doc_type?: string;
  char_count?: number;
  chunk_count?: number;
  created_at?: string;
}

export interface DocumentChunk {
  id: string;
  chunk_index: number;
  total_chunks: number;
  text: string;
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: CitationItem[];
  security?: SecurityInfo;
  provider?: string | null;
  created_at?: string;
}

export interface ChatSettings {
  model: string;
  topK: number;
  temperature: number;
  strictSecurity: boolean;
  useRag: boolean;
}

export interface CveItem {
  id: string;
  description: string;
  severity: string;
  score?: number | null;
  published?: string | null;
  url?: string;
}

export interface SourceItem {
  id: string;
  name: string;
  category: string;
  url: string;
  description: string;
  status: string;
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

export async function uploadDocumentFile(file: File, title?: string, sourceUrl?: string) {
  const content_base64 = await fileToBase64(file);
  const { data } = await api.post<{ document: DocumentItem; storage: string }>("/documents/upload", {
    filename: file.name,
    content_base64,
    title: title?.trim() || file.name,
    source_url: sourceUrl?.trim() || null,
  });
  return data.document;
}

export interface StreamCallbacks {
  onMeta: (meta: {
    conversation_id: string;
    user_message_id: string;
    citations: CitationItem[];
    security: SecurityInfo;
    provider: string;
    model: string | null;
    retrieval_method: string;
  }) => void;
  onToken: (token: string) => void;
  onDone: (done: {
    message_id: string;
    content: string;
    provider: string;
    elapsed_ms: number;
  }) => void;
  onError: (err: string) => void;
}

export async function streamChatMessage(
  body: {
    message: string;
    conversation_id?: string | null;
    model?: string | null;
    top_k: number;
    temperature: number;
    strict_security: boolean;
    use_rag: boolean;
  },
  callbacks: StreamCallbacks,
  signal: AbortSignal
) {
  const response = await fetch(`${API_BASE_URL}/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok || !response.body) {
    throw new Error(`HTTP ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let meta: Parameters<StreamCallbacks["onMeta"]>[0] | null = null;
  let backendTokens = "";
  let donePayload: { message_id: string; content: string; provider: string; elapsed_ms: number } | null = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";

    for (const rawEvent of events) {
      const lines = rawEvent.split("\n");
      let eventName = "message";
      let dataStr = "";
      for (const line of lines) {
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        else if (line.startsWith("data:")) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      const parsed = JSON.parse(dataStr);
      if (eventName === "meta") {
        meta = parsed;
        callbacks.onMeta(parsed);
      } else if (eventName === "token") {
        backendTokens += parsed.token || "";
      } else if (eventName === "done") {
        donePayload = parsed;
      } else if (eventName === "error") {
        callbacks.onError(parsed.error || "Unknown error");
      }
    }
  }

  if (backendTokens) callbacks.onToken(backendTokens);
  if (donePayload) callbacks.onDone(donePayload);
}
