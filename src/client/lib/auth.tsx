import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AccountUser } from "../../shared/dto";
import { api, ApiError } from "./api";

const AUTH_ME_PATH = "/api/auth/me";
const AUTH_LOGOUT_PATH = "/api/auth/logout";
const ANONYMOUS_HTTP_STATUSES = new Set([401, 403]);

export type AuthStatus = "loading" | "authenticated" | "anonymous" | "unavailable";

type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; user: AccountUser }
  | { status: "anonymous" }
  | { status: "unavailable" };

interface AuthContextValue {
  status: AuthStatus;
  user: AccountUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  retry: () => Promise<void>;
  setUser: (user: AccountUser | null) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** 401/403 means there is no valid session; any other failure means the check could not run. */
function isAnonymousResponse(error: unknown): boolean {
  return error instanceof ApiError && ANONYMOUS_HTTP_STATUSES.has(error.status);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  // Only the latest session request may update state, so a slow response cannot
  // overwrite a newer login, logout or retry outcome.
  const requestIdRef = useRef(0);

  const refresh = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setState({ status: "loading" });
    try {
      const body = await api<{ user: AccountUser | null }>(AUTH_ME_PATH);
      if (requestId !== requestIdRef.current) return;
      setState(body.user ? { status: "authenticated", user: body.user } : { status: "anonymous" });
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      setState(isAnonymousResponse(error) ? { status: "anonymous" } : { status: "unavailable" });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setUser = useCallback((user: AccountUser | null) => {
    requestIdRef.current += 1;
    setState(user ? { status: "authenticated", user } : { status: "anonymous" });
  }, []);

  const signOut = useCallback(async () => {
    requestIdRef.current += 1;
    try {
      await api(AUTH_LOGOUT_PATH, { method: "POST" });
    } catch (error) {
      // A rejected session is already signed out; any other failure leaves the server
      // session possibly alive, so keep the authenticated state and let the caller report it.
      if (!isAnonymousResponse(error)) {
        throw error;
      }
    }
    setState({ status: "anonymous" });
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    return {
      status: state.status,
      user: state.status === "authenticated" ? state.user : null,
      loading: state.status === "loading",
      refresh,
      retry: refresh,
      setUser,
      signOut,
    };
  }, [state, refresh, setUser, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return value;
}
