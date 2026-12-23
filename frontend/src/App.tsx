// src/App.tsx
import React, { useEffect, useState } from "react";
import { Routes, Route, Navigate, NavLink, useLocation, useNavigate } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import Login from "@/components/Login";
import ChatWorkspace from "@/components/ChatWorkspace";
import UploadDoc from "@/components/UploadDoc";
import CveSearch from "@/components/CveSearch";
import Sources from "@/components/Sources";
import { isSupabaseConfigured, supabase } from "@/supabaseClient";

const LOCAL_SESSION_KEY = "cybersage_local_session";

interface LocalUser {
  id: string;
  email: string;
  isLocal?: boolean;
}

type AppUser = User | LocalUser;

function App() {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (isSupabaseConfigured && supabase) {
      const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
        setUser(session?.user ?? null);
        setAuthReady(true);
      });

      supabase.auth
        .getSession()
        .then(({ data }) => {
          setUser(data.session?.user ?? null);
          setAuthReady(true);
        })
        .catch(() => {
          setUser(null);
          setAuthReady(true);
        });

      return () => {
        listener?.subscription.unsubscribe();
      };
    }

    // Without Supabase configured, restore local session or auto-enter local workspace
    const saved = localStorage.getItem(LOCAL_SESSION_KEY);
    if (saved) {
      try {
        setUser(JSON.parse(saved) as LocalUser);
      } catch {
        const autoUser: LocalUser = {
          id: "local-user",
          email: "analyst@cybersec-rag.local",
          isLocal: true,
        };
        localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(autoUser));
        setUser(autoUser);
      }
    } else {
      const autoUser: LocalUser = {
        id: "local-user",
        email: "analyst@cybersec-rag.local",
        isLocal: true,
      };
      localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(autoUser));
      setUser(autoUser);
    }
    setAuthReady(true);
  }, []);

  useEffect(() => {
    if (authReady && user && (location.pathname === "/" || location.pathname === "/login")) {
      navigate("/chat", { replace: true });
    }
  }, [authReady, user, location.pathname, navigate]);

  const handleLocalLogin = (email: string) => {
    const localUser: LocalUser = {
      id: "local-user",
      email: email || "analyst@cybersec-rag.local",
      isLocal: true,
    };
    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(localUser));
    setUser(localUser);
    navigate("/chat", { replace: true });
  };

  const handleSignOut = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    localStorage.removeItem(LOCAL_SESSION_KEY);
    setUser(null);
    navigate("/login", { replace: true });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#212121] text-[#ececec] flex items-center justify-center">
        <div className="text-sm text-gray-400">Loading CyberSec-RAG...</div>
      </div>
    );
  }

  const PrivateRoute = ({ children }: { children: React.ReactElement }) => {
    return user ? children : <Navigate to="/login" replace />;
  };

  const SecondaryLayout = ({ children }: { children: React.ReactElement }) => (
    <div className="min-h-screen bg-[#212121] text-[#ececec] flex flex-col">
      <header className="h-14 px-5 border-b border-white/10 bg-[#171717] flex items-center justify-between">
        <NavLink to="/chat" className="flex items-center gap-2.5 text-white font-semibold text-sm">
          CyberSec-RAG
        </NavLink>
        <nav className="flex items-center gap-1.5 text-xs">
          <NavLink
            to="/chat"
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-lg ${isActive ? "bg-sky-500/15 text-sky-300" : "text-gray-300 hover:bg-gray-800"}`
            }
          >
            Chat
          </NavLink>
          <NavLink
            to="/cve"
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-lg ${isActive ? "bg-sky-500/15 text-sky-300" : "text-gray-300 hover:bg-gray-800"}`
            }
          >
            CVE Search
          </NavLink>
          <NavLink
            to="/upload"
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-lg ${isActive ? "bg-sky-500/15 text-sky-300" : "text-gray-300 hover:bg-gray-800"}`
            }
          >
            Documents
          </NavLink>
          <NavLink
            to="/sources"
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-lg ${isActive ? "bg-sky-500/15 text-sky-300" : "text-gray-300 hover:bg-gray-800"}`
            }
          >
            Sources
          </NavLink>
        </nav>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#212121] text-[#ececec]">
      <Routes>
        <Route path="/login" element={<Login onLocalLogin={handleLocalLogin} />} />
        <Route
          path="/chat"
          element={
            <PrivateRoute>
              <ChatWorkspace
                userEmail={user?.email || "analyst@cybersec-rag.local"}
                isLocalMode={!isSupabaseConfigured}
                onSignOut={handleSignOut}
              />
            </PrivateRoute>
          }
        />
        <Route
          path="/upload"
          element={
            <PrivateRoute>
              <SecondaryLayout>
                <UploadDoc />
              </SecondaryLayout>
            </PrivateRoute>
          }
        />
        <Route
          path="/cve"
          element={
            <PrivateRoute>
              <SecondaryLayout>
                <CveSearch />
              </SecondaryLayout>
            </PrivateRoute>
          }
        />
        <Route
          path="/sources"
          element={
            <PrivateRoute>
              <SecondaryLayout>
                <Sources />
              </SecondaryLayout>
            </PrivateRoute>
          }
        />
        <Route path="*" element={<Navigate to={user ? "/chat" : "/login"} replace />} />
      </Routes>
    </div>
  );
}

export default App;
