import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, type AccountRole, type HubApi } from "../api/client";

export interface Account {
  id: string;
  username: string;
  role: AccountRole;
}

type AuthState =
  | { status: "loading" }
  | { status: "unavailable"; message: string }
  | { status: "anonymous"; notice?: string }
  | { status: "authenticated"; account: Account };

interface AuthValue {
  api: HubApi;
  state: AuthState;
  login(username: string, password: string): Promise<void>;
  signup(invite: string, username: string, password: string): Promise<void>;
  /** Finishes a Google sign-up with the chosen username. */
  googleSignup(username: string): Promise<void>;
  logout(): Promise<void>;
  retry(): void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({
  api,
  children,
}: {
  api: HubApi;
  children: ReactNode;
}) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  // Restore an existing session when the page loads.
  useEffect(() => {
    let cancelled = false;
    api.me().then(
      (session) => {
        if (cancelled) return;
        api.setCsrfToken(session.csrfToken);
        setState({ status: "authenticated", account: session.account });
      },
      (error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 0) {
          setState({ status: "unavailable", message: error.message });
        } else {
          setState({ status: "anonymous" });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [api, attempt]);

  // The server ended the session (expired, revoked, or password reset).
  useEffect(
    () =>
      api.onUnauthorized(() => {
        api.setCsrfToken(null);
        setState({
          status: "anonymous",
          notice: "Your session has ended. Please sign in again.",
        });
      }),
    [api],
  );

  const login = useCallback(
    async (username: string, password: string) => {
      const session = await api.login(username, password);
      api.setCsrfToken(session.csrfToken);
      setState({ status: "authenticated", account: session.account });
    },
    [api],
  );

  const signup = useCallback(
    async (invite: string, username: string, password: string) => {
      const session = await api.signup(invite, username, password);
      api.setCsrfToken(session.csrfToken);
      setState({ status: "authenticated", account: session.account });
    },
    [api],
  );

  const googleSignup = useCallback(
    async (username: string) => {
      const session = await api.googleSignup(username);
      api.setCsrfToken(session.csrfToken);
      setState({ status: "authenticated", account: session.account });
    },
    [api],
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Sign out locally even if the server can't be reached.
    }
    api.setCsrfToken(null);
    setState({ status: "anonymous" });
  }, [api]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo(
    () => ({ api, state, login, signup, googleSignup, logout, retry }),
    [api, state, login, signup, googleSignup, logout, retry],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

export function useApi(): HubApi {
  return useAuth().api;
}
