import { Navigate, useLocation } from "react-router-dom";
import { useAppSelector } from "../store/hooks";
import { tokenStore } from "../services/api";

/**
 * Guards routes that require an authenticated session. Falls back to the stored
 * token so a hard refresh (before the /auth/me hydration resolves) does not
 * bounce an authenticated user to the login screen.
 */
export default function ProtectedRoute({ children }: { children: JSX.Element }) {
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const location = useLocation();

  if (!isAuthenticated && !tokenStore.getAccess()) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return children;
}
