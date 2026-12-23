import React, { useState } from "react";
import { isSupabaseConfigured, supabase } from "@/supabaseClient";
import { ShieldIcon } from "@/components/Icons";

interface LoginProps {
  onLocalLogin: (email: string) => void;
}

export default function Login({ onLocalLogin }: LoginProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!isSupabaseConfigured || !supabase) {
      onLocalLogin(email.trim() || "analyst@cybersec-rag.local");
      return;
    }

    setLoading(true);
    try {
      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
      } else {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
        });
        if (signUpError) throw signUpError;
        setMessage("Check your email to confirm your account before signing in.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0d0f12] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#14171d] border border-gray-800 rounded-2xl p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-11 w-11 rounded-xl bg-sky-500/15 border border-sky-500/35 flex items-center justify-center text-sky-400">
            <ShieldIcon className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-white">CyberSec-RAG</h1>
            <p className="text-sm text-gray-400">Cybersecurity Knowledge & Threat Analysis</p>
          </div>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-5 rounded-xl bg-sky-500/10 border border-sky-500/30 p-3.5 text-sm text-sky-200">
            Running without Supabase env vars. Click below to enter local mode immediately.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm text-gray-300 mb-1.5">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="analyst@cybersec-rag.local"
              required={isSupabaseConfigured}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d0f12] border border-gray-700 text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent"
            />
          </div>

          {isSupabaseConfigured && (
            <div>
              <label htmlFor="password" className="block text-sm text-gray-300 mb-1.5">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d0f12] border border-gray-700 text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-2 text-sm text-red-300">
              {error}
            </div>
          )}

          {message && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-sm text-emerald-300">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-gray-950 font-semibold transition-colors"
          >
            {loading
              ? "Please wait..."
              : isSupabaseConfigured
                ? mode === "signin"
                  ? "Sign in"
                  : "Create account"
                : "Open CyberSec-RAG"}
          </button>
        </form>

        {isSupabaseConfigured && (
          <div className="mt-5 text-center text-sm text-gray-400">
            {mode === "signin" ? "Need an account?" : "Already have an account?"}{" "}
            <button
              type="button"
              onClick={() => {
                setMode(mode === "signin" ? "signup" : "signin");
                setError(null);
                setMessage(null);
              }}
              className="text-sky-400 hover:text-sky-300 font-medium"
            >
              {mode === "signin" ? "Sign up" : "Sign in"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
