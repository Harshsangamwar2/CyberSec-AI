import React, { useEffect, useState } from "react";
import { api, type DocumentItem, uploadDocumentFile } from "@/lib/api";
import { TrashIcon } from "@/components/Icons";

export default function UploadDoc() {
  const [title, setTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [content, setContent] = useState("");
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadDocuments = async () => {
    try {
      const { data } = await api.get<{ documents?: DocumentItem[] }>("/documents");
      setDocuments(data.documents ?? []);
    } catch {
      // Backend might be offline; handled on submit as well
    }
  };

  useEffect(() => {
    void loadDocuments();
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitting(true);
    setStatus(null);
    try {
      const doc = await uploadDocumentFile(file, title || file.name, sourceUrl);
      setStatus({
        type: "ok",
        text: `Uploaded & indexed "${doc.title}" into ${doc.chunk_count ?? 1} searchable chunk(s).`,
      });
      await loadDocuments();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Failed to upload file.";
      setStatus({ type: "err", text: msg });
    } finally {
      setSubmitting(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    setSubmitting(true);
    setStatus(null);
    try {
      const { data } = await api.post<{ document: DocumentItem }>("/documents", {
        title: title.trim(),
        source_url: sourceUrl.trim() || null,
        content: content.trim(),
      });
      setTitle("");
      setSourceUrl("");
      setContent("");
      setStatus({
        type: "ok",
        text: `Indexed "${data.document.title}" into ${data.document.chunk_count ?? 1} chunk(s).`,
      });
      await loadDocuments();
    } catch {
      setStatus({
        type: "err",
        text: "Failed to upload document. Ensure the backend API is running on port 8000.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      await api.delete(`/documents/${docId}`);
      await loadDocuments();
    } catch {
      setStatus({ type: "err", text: "Failed to delete document." });
    }
  };

  return (
    <div className="p-6 max-w-4xl w-full mx-auto space-y-8">
      <div>
        <h2 className="text-2xl font-semibold text-white">Document Knowledge Base</h2>
        <p className="text-sm text-gray-400 mt-1">
          Upload cybersecurity reports, CVEs, or notes. Documents are chunked and indexed in SQLite for RAG citations.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[#14171d] border border-gray-800 rounded-2xl p-6 space-y-4"
      >
        <div>
          <label htmlFor="doc-file" className="block text-sm text-gray-300 mb-1.5">
            Upload a file directly (.txt, .md, .json, .csv, .log, .yaml, .xml, .html, text-based .pdf)
          </label>
          <input
            id="doc-file"
            type="file"
            accept=".txt,.md,.markdown,.json,.csv,.log,.yaml,.yml,.xml,.html,.htm,.pdf"
            disabled={submitting}
            onChange={handleFileUpload}
            className="block w-full text-sm text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-sky-500 file:text-gray-950 file:font-semibold hover:file:bg-sky-400"
          />
        </div>

        <hr className="border-gray-800" />

        <div>
          <label htmlFor="doc-title" className="block text-sm text-gray-300 mb-1.5">
            Or paste document title
          </label>
          <input
            id="doc-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder="e.g., Apache HTTP Server Hardening Checklist"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#0d0f12] border border-gray-700 text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        <div>
          <label htmlFor="doc-url" className="block text-sm text-gray-300 mb-1.5">
            Source URL (optional)
          </label>
          <input
            id="doc-url"
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://nvd.nist.gov/..."
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#0d0f12] border border-gray-700 text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        <div>
          <label htmlFor="doc-content" className="block text-sm text-gray-300 mb-1.5">
            Document Content
          </label>
          <textarea
            id="doc-content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
            rows={6}
            placeholder="Paste advisory notes, remediation steps, or security policy text..."
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#0d0f12] border border-gray-700 text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        {status && (
          <div
            className={`rounded-lg px-3.5 py-2.5 text-sm border ${
              status.type === "ok"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-red-500/10 border-red-500/30 text-red-300"
            }`}
          >
            {status.text}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-gray-950 font-semibold text-sm transition-colors"
        >
          {submitting ? "Indexing..." : "Index Pasted Document"}
        </button>
      </form>

      <section className="space-y-3">
        <h3 className="text-lg font-medium text-white">Indexed Documents ({documents.length})</h3>
        {documents.length === 0 ? (
          <div className="bg-[#14171d] border border-gray-800 rounded-xl p-6 text-sm text-gray-400">
            No documents indexed yet.
          </div>
        ) : (
          <div className="space-y-3">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="bg-[#14171d] border border-gray-800 rounded-xl p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-medium text-gray-100">{doc.title}</div>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs text-gray-400">
                    <span>{doc.chunk_count ?? 0} chunks</span>
                    <span>·</span>
                    <span>{doc.doc_type === "builtin-reference" ? "Built-in Reference" : "Uploaded"}</span>
                    {doc.char_count ? (
                      <>
                        <span>·</span>
                        <span>{doc.char_count.toLocaleString()} chars</span>
                      </>
                    ) : null}
                  </div>
                  {doc.source_url && (
                    <a
                      href={doc.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-sky-400 hover:underline break-all mt-1 inline-block"
                    >
                      {doc.source_url}
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(doc.id)}
                  className="p-2 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10 shrink-0"
                  title="Delete document"
                >
                  <TrashIcon className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
