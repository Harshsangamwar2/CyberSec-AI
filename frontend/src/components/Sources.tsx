import React, { useEffect, useState } from "react";
import { api, type SourceItem } from "@/lib/api";

export default function Sources() {
  const [sources, setSources] = useState<SourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ sources?: SourceItem[] }>("/sources")
      .then(({ data }) => {
        setSources(data.sources ?? []);
      })
      .catch(() => {
        setError("Could not load sources from /api/sources. Ensure the backend server is running.");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  return (
    <div className="p-6 max-w-4xl w-full mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-white">Security Sources</h2>
        <p className="text-sm text-gray-400 mt-1">
          Reference feeds and frameworks connected to Cybersec.
        </p>
      </div>

      {loading && <div className="text-sm text-gray-400">Loading sources...</div>}

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sources.map((src) => (
            <div
              key={src.id}
              className="bg-gray-900 border border-gray-800 rounded-xl p-5 flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-white">{src.name}</h3>
                  <span className="text-xs text-sky-400">{src.category}</span>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-800 text-gray-300 border border-gray-700">
                  {src.status}
                </span>
              </div>
              <p className="text-sm text-gray-400 flex-1">{src.description}</p>
              <a
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-sky-400 hover:underline break-all"
              >
                {src.url}
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
