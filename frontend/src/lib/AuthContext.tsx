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
  const [isAuthenticated, setIsAuthenticated] = useState(hasSession);
  const [hasLoggedOut, setHasLoggedOut] = useState(false);

  useEffect(() => onSessionEnded(() => setIsAuthenticated(false)), []);

  async function login(email: string, password: string) {
    startSession(await authApi.login(email, password));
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
