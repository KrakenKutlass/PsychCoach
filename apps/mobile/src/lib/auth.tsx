import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { MeDTO } from "@psycoach/shared";
import { api, secureTokenStore, setUnauthorizedHandler } from "./client";
import { ApiError } from "./api";

type Status = "loading" | "signedOut" | "signedIn";

interface AuthState {
  status: Status;
  me: MeDTO | null;
  signIn(email: string, password: string): Promise<void>;
  signUp(name: string, email: string, password: string): Promise<void>;
  signInAsGuest(): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [me, setMe] = useState<MeDTO | null>(null);

  const refresh = useCallback(async () => {
    const token = await secureTokenStore.get();
    if (!token) {
      setStatus("signedOut");
      return;
    }
    try {
      setMe(await api.me());
      setStatus("signedIn");
    } catch (e) {
      if (e instanceof ApiError && e.isUnauthorized) {
        await secureTokenStore.set(null);
        setStatus("signedOut");
      } else {
        // Offline at launch: keep the stored session and let screens show their offline state.
        setStatus("signedIn");
      }
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void secureTokenStore.set(null);
      setMe(null);
      setStatus("signedOut");
    });
    void refresh();
    return () => setUnauthorizedHandler(null);
  }, [refresh]);

  const value = useMemo<AuthState>(
    () => ({
      status,
      me,
      refresh,
      async signIn(email, password) {
        await api.signIn(email, password);
        await refresh();
      },
      async signInAsGuest() {
        await api.signInAsGuest();
        await refresh();
      },
      async signUp(name, email, password) {
        await api.signUp({ name, email, password, over18Confirmed: true });
        await refresh();
      },
      async signOut() {
        await api.signOut().catch(() => undefined);
        setMe(null);
        setStatus("signedOut");
      },
    }),
    [status, me, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
