import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, onAuthLost, refreshSession, setAccessToken } from "@/lib/api";
import { ageBand } from "@/lib/age";
import type { AuthResponse, LoginBody, Settings, SignupBody, User } from "@/lib/types";

type Status = "loading" | "authed" | "anon";
interface AuthCtx {
  status: Status; user: User | null; settings: Settings | null; expired: boolean; theme: "light" | "dark";
  login(b: LoginBody): Promise<void>; signup(b: SignupBody): Promise<void>; logout(): Promise<void>;
  setUser(u: User): void; updateSettings(p: Partial<Settings>): Promise<Settings>; toggleTheme(): void;
}
const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);
export const useAuth = () => useContext(Ctx);

const THEME_KEY = "guruji-theme";
const readTheme = (): "light" | "dark" => {
  try { const v = localStorage.getItem(THEME_KEY); if (v === "light" || v === "dark") return v; } catch { /* storage blocked */ }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUserState] = useState<User | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [expired, setExpired] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">(readTheme);

  // appearance: theme + age band live on <html>
  useEffect(() => { document.documentElement.dataset.theme = theme; try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ } }, [theme]);
  useEffect(() => { document.documentElement.dataset.age = ageBand(user); }, [user]);

  const enter = useCallback(async (r: AuthResponse) => {
    setAccessToken(r.access_token);
    setUserState(r.user);
    const s = await api<Settings>("/settings");
    setSettings(s); setTheme(s.theme); setExpired(false); setStatus("authed");
  }, []);

  const clear = useCallback((wasExpired: boolean) => {
    setAccessToken(null); setUserState(null); setSettings(null); setStatus("anon"); setExpired(wasExpired);
    qc.clear(); // no data from one account may linger for the next one on the same device
  }, [qc]);

  useEffect(() => {
    onAuthLost(() => clear(true));
    let alive = true;
    (async () => {
      const r = await refreshSession();   // restores the persistent session after a page reload
      if (!alive) return;
      if (!r) { setStatus("anon"); return; }
      try { await enter(r); } catch { if (alive) clear(false); }
    })();
    return () => { alive = false; onAuthLost(null); };
  }, [clear, enter]);

  const login = useCallback(async (b: LoginBody) => { await enter(await api<AuthResponse>("/auth/login", { method: "POST", body: b, auth: false })); }, [enter]);
  const signup = useCallback(async (b: SignupBody) => { await enter(await api<AuthResponse>("/auth/signup", { method: "POST", body: b, auth: false })); }, [enter]);
  const logout = useCallback(async () => {
    try { await api("/auth/logout", { method: "POST", auth: false }); } catch { /* cookie cleared best-effort */ }
    clear(false);
  }, [clear]);
  const updateSettings = useCallback(async (p: Partial<Settings>) => {
    const s = await api<Settings>("/settings", { method: "PATCH", body: p });
    setSettings(s); if (p.theme) setTheme(s.theme); return s;
  }, []);
  const toggleTheme = useCallback(() => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);                                           // instant, then persist to the account
    if (status === "authed") api<Settings>("/settings", { method: "PATCH", body: { theme: next } }).then(setSettings).catch(() => {});
  }, [theme, status]);

  const value = useMemo<AuthCtx>(() => ({ status, user, settings, expired, theme, login, signup, logout, setUser: setUserState, updateSettings, toggleTheme }),
    [status, user, settings, expired, theme, login, signup, logout, updateSettings, toggleTheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
