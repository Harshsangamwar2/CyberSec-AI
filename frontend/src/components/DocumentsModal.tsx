import React, { useRef, useState } from "react";
import {
  api,
  type DocumentChunk,
  type DocumentItem,
  uploadDocumentFile,
} from "@/lib/api";
import { FileTextIcon, PlusIcon, TrashIcon, XIcon } from "@/components/Icons";

interface DocumentsModalProps {
  open: boolean;
  onClose: () => void;
  documents: DocumentItem[];
  onRefresh: () => Promise<void>;
}

export default function DocumentsModal({
  open,
  onClose,
  documents,
  onRefresh,
}: DocumentsModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<{ doc: DocumentItem; chunks: DocumentChunk[] } | null>(null);

  if (!open) return null;

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatus(null);
    try {
      const doc = await uploadDocumentFile(file);
      setStatus({
        ok: true,
        text: `Indexed "${doc.title}" into ${doc.chunk_count ?? 1} searchable chunk(s).`,
      });
      await onRefresh();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err instanceof Error ? err.message : "Upload failed.");
      setStatus({ ok: false, text: msg });
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  const handlePasteIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setBusy(true);
    setStatus(null);
    try {
      const { data } = await api.post<{ document: DocumentItem }>("/documents", {
        title: title.trim(),
        content: content.trim(),
        source_url: sourceUrl.trim() || null,
      });
      setTitle("");
      setContent("");
      setSourceUrl("");
      setStatus({
        ok: true,
        text: `Indexed "${data.document.title}" into ${data.document.chunk_count ?? 1} chunk(s).`,
      });
      await onRefresh();
    } catch {
      setStatus({ ok: false, text: "Could not ingest document. Is the backend running?" });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      await api.delete(`/documents/${docId}`);
      if (selectedDoc?.doc.id === docId) setSelectedDoc(null);
      await onRefresh();
    } catch {
      setStatus({ ok: false, text: "Failed to delete document." });
    }
  };

  const handleInspect = async (doc: DocumentItem) => {
    try {
      const { data } = await api.get<{ chunks: DocumentChunk[] }>(`/documents/${doc.id}`);
      setSelectedDoc({ doc, chunks: data.chunks || [] });
    } catch {
      setStatus({ ok: false, text: "Failed to load document chunks." });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-xl bg-[#171717] border-l border-white/10 h-full flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-gray-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Knowledge Base Documents</h2>
            <p className="text-xs text-gray-400">
              Uploaded files are chunked and indexed in SQLite for RAG retrieval.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800"
            aria-label="Close documents panel"
          >
            <XIcon />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* File upload drop button */}
          <div className="rounded-xl border border-dashed border-white/15 bg-[#212121] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-gray-100">Upload report, advisory, or log</div>
              <div className="text-xs text-gray-400 mt-0.5">
                Supports .txt, .md, .json, .csv, .log, .yaml, .xml, .html, text-based .pdf
              </div>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.md,.markdown,.json,.csv,.log,.yaml,.yml,.xml,.html,.htm,.pdf"
              className="hidden"
              onChange={handleFilePick}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-gray-200 disabled:opacity-50 text-[#171717] font-semibold text-xs shrink-0"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              Choose File
            </button>
          </div>

          {status && (
            <div
              className={`rounded-lg px-3.5 py-2.5 text-xs border ${
                status.ok
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-red-500/10 border-red-500/30 text-red-300"
              }`}
            >
              {status.text}
            </div>
          )}

          {/* Quick paste form */}
          <form onSubmit={handlePasteIngest} className="space-y-2.5 bg-[#212121] border border-white/10 rounded-xl p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-400">
              Or paste text / CVE notes
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Document title (e.g., Internal Incident Report #42)"
              required
              className="w-full px-3 py-2 rounded-lg bg-[#161b24] border border-gray-700 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="Source URL (optional)"
              className="w-full px-3 py-2 rounded-lg bg-[#161b24] border border-gray-700 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={3}
              required
              placeholder="Paste advisory, threat-intel summary, or remediation notes..."
              className="w-full px-3 py-2 rounded-lg bg-[#161b24] border border-gray-700 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-100 text-xs font-medium"
            >
              Index Text
            </button>
          </form>

          {/* Document list */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-400">
              Indexed Documents ({documents.length})
            </div>
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="rounded-xl border border-gray-800 bg-[#0c0f14] p-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => handleInspect(doc)}
                    className="text-left flex items-center gap-2 text-sm font-medium text-gray-100 hover:text-sky-300 transition-colors"
                  >
                    <FileTextIcon className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="truncate">{doc.title}</span>
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-gray-400">
                    <span className="px-1.5 py-0.5 rounded bg-gray-800 text-gray-300">
                      {doc.chunk_count ?? 0} chunks
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-gray-800/70 text-gray-400">
                      {doc.doc_type === "builtin-reference" ? "Built-in Reference" : "Uploaded"}
                    </span>
                    {doc.char_count ? <span>{doc.char_count.toLocaleString()} chars</span> : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(doc.id)}
                  title="Delete document"
                  className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10"
                >
                  <TrashIcon className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Chunk inspector */}
          {selectedDoc && (
            <div className="rounded-xl border border-sky-500/30 bg-[#0b0e14] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-sky-300">
                  Chunks for: {selectedDoc.doc.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedDoc(null)}
                  className="text-xs text-gray-400 hover:text-white"
                >
                  Close
                </button>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {selectedDoc.chunks.map((c) => (
                  <div key={c.id} className="p-2.5 rounded-lg bg-[#141923] border border-gray-800">
                    <div className="text-[11px] font-semibold text-gray-400 mb-1">
                      Chunk {c.chunk_index + 1} / {c.total_chunks}
                    </div>
                    <p className="text-xs text-gray-300 whitespace-pre-wrap">{c.text}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
