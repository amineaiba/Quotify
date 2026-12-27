import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { endSession, hasSession, onSessionEnded, startSession } from "./api";
import { authApi } from "./auth";

type AuthState = {
  /** There is a stored session. The first request renews it, or ends it when the server refuses. */
  isAuthenticated: boolean;
  /** Left on purpose, so the next login does not reopen the last page. */
  hasLoggedOut: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (fields: { email: string; password: string; name: string }) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [isAuthenticated, setIsAuthenticated] = useState(hasSession);
  const [hasLoggedOut, setHasLoggedOut] = useState(false);

  useEffect(() => onSessionEnded(() => setIsAuthenticated(false)), []);

  // The next account on this device must not see this one's data.
  useEffect(() => {
    if (!isAuthenticated) queryClient.clear();
  }, [isAuthenticated, queryClient]);

  async function login(email: string, password: string) {
    startSession(await authApi.login(email, password));
    // Again here: a save still running at logout can write to the cache after it was cleared.
    queryClient.clear();
    setHasLoggedOut(false);
    setIsAuthenticated(true);
  }

  async function register(fields: { email: string; password: string; name: string }) {
    await authApi.register(fields);
    await login(fields.email, fields.password);
  }

  async function logout() {
    const stored = endSession();
    setHasLoggedOut(true);
    setIsAuthenticated(false);
    if (stored) await authApi.logout(stored).catch(() => {});
  }

  return (
    <AuthContext.Provider value={{ isAuthenticated, hasLoggedOut, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
