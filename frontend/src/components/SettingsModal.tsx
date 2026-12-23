import React from "react";
import { type ChatSettings, type HealthInfo } from "@/lib/api";
import { XIcon } from "@/components/Icons";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: ChatSettings;
  onChange: (next: ChatSettings) => void;
  health: HealthInfo | null;
  onRefreshHealth: () => void;
}

export default function SettingsModal({
  open,
  onClose,
  settings,
  onChange,
  health,
  onRefreshHealth,
}: SettingsModalProps) {
  if (!open) return null;

  const models = health?.ollama.models ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-[#171717] border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-800 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800"
            aria-label="Close settings"
          >
            <XIcon />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Live status */}
          <div className="rounded-xl bg-[#212121] border border-white/10 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-gray-300 uppercase tracking-wide">System Status</span>
              <button
                type="button"
                onClick={onRefreshHealth}
                className="text-sky-400 hover:text-sky-300 font-medium"
              >
                Refresh
              </button>
            </div>
            <div className="flex justify-between text-gray-400">
              <span>Ollama LLM</span>
              <span className={health?.ollama.online ? "text-emerald-400" : "text-amber-400"}>
                {health?.ollama.online
                  ? `Online (${health.ollama.active_model || "no model"})`
                  : "Offline (extractive fallback)"}
              </span>
            </div>
            <div className="flex justify-between text-gray-400">
              <span>Retrieval Engine</span>
              <span className="text-gray-200 font-mono">
                {health?.retrieval.engine || "sqlite-tfidf-cosine"}
              </span>
            </div>
            <div className="flex justify-between text-gray-400">
              <span>Indexed Knowledge</span>
              <span className="text-gray-200">
                {health?.retrieval.documents ?? 0} docs / {health?.retrieval.chunks ?? 0} chunks
              </span>
            </div>
            <div className="flex justify-between text-gray-400">
              <span>PostgreSQL (port 5432)</span>
              <span className={health?.retrieval.vector_db_postgres_listening ? "text-emerald-400" : "text-gray-500"}>
                {health?.retrieval.vector_db_postgres_listening
                  ? "Listening (migration pending)"
                  : "Not running"}
              </span>
            </div>
          </div>

          {/* Model selection */}
          <div>
            <label htmlFor="ollama-model" className="block text-sm font-medium text-gray-200 mb-1.5">
              Ollama Model
            </label>
            {models.length > 0 ? (
              <select
                id="ollama-model"
                value={settings.model || health?.ollama.active_model || models[0]}
                onChange={(e) => onChange({ ...settings, model: e.target.value })}
                className="w-full px-3 py-2.5 rounded-lg bg-[#161b24] border border-gray-700 text-sm text-gray-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
              >
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            ) : (
              <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                No Ollama models detected. Run <code className="font-mono">ollama pull qwen2.5:3b</code>{" "}
                or start Ollama.
              </div>
            )}
          </div>

          {/* Toggles */}
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-gray-200">RAG Context Retrieval</div>
                <div className="text-xs text-gray-400">Search uploaded docs & live NVD CVE IDs</div>
              </div>
              <input
                type="checkbox"
                checked={settings.useRag}
                onChange={(e) => onChange({ ...settings, useRag: e.target.checked })}
                className="h-4 w-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-gray-200">Prompt-Injection Guard (Strict)</div>
                <div className="text-xs text-gray-400">
                  Block direct override/exfiltration prompts and sandbox retrieved chunks
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.strictSecurity}
                onChange={(e) => onChange({ ...settings, strictSecurity: e.target.checked })}
                className="h-4 w-4 accent-sky-500"
              />
            </label>
          </div>

          {/* Sliders */}
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-gray-300">Retrieved Chunks (Top-K)</span>
                <span className="text-sky-400 font-mono">{settings.topK}</span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={1}
                value={settings.topK}
                onChange={(e) => onChange({ ...settings, topK: Number(e.target.value) })}
                className="w-full accent-sky-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-gray-300">Temperature</span>
                <span className="text-sky-400 font-mono">{settings.temperature.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={settings.temperature}
                onChange={(e) => onChange({ ...settings, temperature: Number(e.target.value) })}
                className="w-full accent-sky-500"
              />
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-gray-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white hover:bg-gray-200 text-[#171717] font-semibold text-xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
