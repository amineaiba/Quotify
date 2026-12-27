import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../lib/AuthContext";

/** Without a session: to the login page, which comes back here after. */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, hasLoggedOut } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={hasLoggedOut ? null : { from: location }} replace />;
  }
  return <>{children}</>;
}
