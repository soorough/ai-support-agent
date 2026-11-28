import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as authApi from "../api/auth";
import { setUnauthorizedHandler } from "../api/client";
import type { User } from "../api/types";

type Status = "loading" | "authenticated" | "anonymous";

interface AuthContextValue {
  user: User | null;
  status: Status;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  const setSession = useCallback((next: User | null) => {
    setUser(next);
    setStatus(next ? "authenticated" : "anonymous");
  }, []);

  // Restore the session from the httpOnly cookie on page load.
  useEffect(() => {
    authApi
      .fetchMe()
      .then(setSession)
      .catch(() => setSession(null));
  }, [setSession]);

  useEffect(() => {
    setUnauthorizedHandler(() => setSession(null));
    return () => setUnauthorizedHandler(null);
  }, [setSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      login: async (email, password) => setSession(await authApi.login({ email, password })),
      signup: async (name, email, password) =>
        setSession(await authApi.signup({ name, email, password })),
      logout: async () => {
        try {
          await authApi.logout();
        } finally {
          setSession(null);
        }
      },
    }),
    [user, status, setSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
