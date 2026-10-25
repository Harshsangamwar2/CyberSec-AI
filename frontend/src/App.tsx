// src/App.tsx
import React, { useEffect, useState } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import Login from "@/components/Login";
import Chat from "@/components/Chat";
import UploadDoc from "@/components/UploadDoc";
import CveSearch from "@/components/CveSearch";
import Sources from "@/components/Sources";
import { supabase } from "@/supabaseClient";

function App() {
  const [user, setUser] = useState<any>(null);
  const navigate = useNavigate();

  // Listen to auth changes
  useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    // Check initial session
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    });
    return () => {
      listener?.subscription.unsubscribe();
    };
  }, []);

  // Guarded route component
  const PrivateRoute = ({ children }: { children: JSX.Element }) => {
    return user ? children : <Navigate to="/login" replace />;
  };

  // If logged in, default to chat page
  useEffect(() => {
    if (user) {
      navigate("/chat", { replace: true });
    }
  }, [user, navigate]);

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/chat"
          element={
            <PrivateRoute>
              <Chat />
            </PrivateRoute>
          }
        />
        <Route
          path="/upload"
          element={
            <PrivateRoute>
              <UploadDoc />
            </PrivateRoute>
          }
        />
        <Route
          path="/cve"
          element={
            <PrivateRoute>
              <CveSearch />
            </PrivateRoute>
          }
        />
        <Route
          path="/sources"
          element={
            <PrivateRoute>
              <Sources />
            </PrivateRoute>
          }
        />
        <Route path="*" element={<Navigate to={user ? "/chat" : "/login"} replace />} />
      </Routes>
    </div>
  );
}

export default App;
