import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../lib/AuthContext";
import { Loading } from "./PageState";

/**
 * Renders children only once the stored refresh token has been checked.
 * Gating on `isAuthenticated` alone would bounce an already-logged-in user
 * to /login on every hard reload, since AuthContext starts unauthenticated
 * while it trades the refresh token for a session in the background.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-2xl p-4">
        <Loading />
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;

  return <>{children}</>;
}
