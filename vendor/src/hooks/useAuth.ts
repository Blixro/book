import { useCallback } from "react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  setCredentials,
  clearCredentials,
  updateUser,
} from "../store/authSlice";
import type { AuthUser } from "../types";

// Redux-backed auth hook. Provides a small, stable surface (login/logout/user)
// so components do not need to know the store shape. Replaces the previous
// React Context implementation while keeping the same call signature.
export function useAuth() {
  const dispatch = useAppDispatch();
  const { user, token, refreshToken } = useAppSelector((s) => s.auth);

  const login = useCallback(
    (newToken: string, newUser: AuthUser, newRefreshToken?: string | null) => {
      dispatch(
        setCredentials({
          token: newToken,
          user: newUser,
          refreshToken: newRefreshToken ?? null,
        })
      );
    },
    [dispatch]
  );

  const logout = useCallback(() => {
    dispatch(clearCredentials());
  }, [dispatch]);

  const patchUser = useCallback(
    (partial: Partial<AuthUser>) => {
      dispatch(updateUser(partial));
    },
    [dispatch]
  );

  return {
    user,
    token,
    refreshToken,
    isAuthenticated: !!token && !!user,
    login,
    logout,
    patchUser,
  };
}
