import React, { useState } from "react";
import { api, type CveItem } from "@/lib/api";

const severityBadge = (severity: string) => {
  const s = severity.toUpperCase();
  if (s === "CRITICAL") return "bg-red-500/20 text-red-300 border-red-500/30";
  if (s === "HIGH") return "bg-orange-500/20 text-orange-300 border-orange-500/30";
  if (s === "MEDIUM") return "bg-amber-500/20 text-amber-300 border-amber-500/30";
  if (s === "LOW") return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
  return "bg-gray-700/40 text-gray-300 border-gray-600";
};

export default function CveSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CveItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;

    setLoading(true);
    setNote(null);
    setHasSearched(true);
    try {
      const { data } = await api.get<{ results?: CveItem[]; message?: string }>("/cve", {
        params: { q },
      });
      setResults(data.results ?? []);
      setNote(data.message ?? null);
    } catch {
      setResults([]);
      setNote("Failed to reach /api/cve. Ensure the backend server is running on port 8000.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-4xl w-full mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-white">CVE Search</h2>
        <p className="text-sm text-gray-400 mt-1">
          Search vulnerabilities by CVE ID (e.g., <code className="text-sky-300">CVE-2021-44228</code>) or
          product keyword.
        </p>
      </div>

      <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search CVE-2024-3094, OpenSSL, Apache, WordPress..."
          className="flex-1 px-4 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-gray-950 font-semibold text-sm transition-colors"
        >
          {loading ? "Searching..." : "Search CVEs"}
        </button>
      </form>

      {note && (
        <div className="rounded-xl bg-gray-900 border border-gray-800 px-4 py-3 text-sm text-gray-300">
          {note}
        </div>
      )}

      {hasSearched && !loading && results.length === 0 && !note && (
        <div className="rounded-xl bg-gray-900 border border-gray-800 p-6 text-sm text-gray-400">
          No CVEs found for &ldquo;{query}&rdquo;.
        </div>
      )}

      <div className="space-y-4">
        {results.map((cve) => (
          <article
            key={cve.id}
            className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h3 className="font-semibold text-sky-300">{cve.id}</h3>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${severityBadge(
                    cve.severity
                  )}`}
                >
                  {cve.severity}
                  {typeof cve.score === "number" ? ` (${cve.score})` : ""}
                </span>
              </div>
              {cve.published && (
                <span className="text-xs text-gray-500">{cve.published.slice(0, 10)}</span>
              )}
            </div>
            <p className="text-sm text-gray-300 leading-relaxed">{cve.description}</p>
            {cve.url && (
              <a
                href={cve.url}
                target="_blank"
                rel="noreferrer"
                className="inline-block text-xs text-sky-400 hover:underline pt-1"
              >
                View on NVD
              </a>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
