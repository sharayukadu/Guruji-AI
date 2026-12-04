import type { AuthResponse } from "./types";

const BASE = (import.meta.env.VITE_API_BASE ?? "").replace(/\/$/, "");
export const API = `${BASE}/api/v1`;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}

let accessToken: string | null = null;
let authLostHandler: (() => void) | null = null;
export const setAccessToken = (t: string | null) => { accessToken = t; };
export const getAccessToken = () => accessToken;
export const onAuthLost = (fn: (() => void) | null) => { authLostHandler = fn; };

async function toError(res: Response): Promise<ApiError> {
  try {
    const j = await res.json();
    const e = j?.error;
    if (e) return new ApiError(res.status, e.code ?? "error", e.message ?? "Something went wrong.", e.details);
  } catch { /* not JSON */ }
  return new ApiError(res.status, "http_error", res.status >= 500 ? "Something went wrong on our side. Please try again." : "Request failed.");
}

// ---- single-flight refresh: many parallel 401s trigger ONE refresh call ----
let refreshing: Promise<AuthResponse | null> | null = null;
export function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(`${API}/auth/refresh`, { method: "POST", credentials: "include" });
        if (!res.ok) return null;
        const data = (await res.json()) as AuthResponse;
        accessToken = data.access_token;
        return data;
      } catch { return null; }
      finally { refreshing = null; }
    })();
  }
  return refreshing;
}

interface Opts { method?: string; body?: unknown; form?: FormData; query?: Record<string, string | number | undefined | null>; signal?: AbortSignal; auth?: boolean; raw?: boolean }

function build(path: string, o: Opts): [string, RequestInit] {
  const q = o.query ? "?" + new URLSearchParams(Object.entries(o.query).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [k, String(v)])).toString() : "";
  const headers: Record<string, string> = {};
  if (o.auth !== false && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let body: BodyInit | undefined;
  if (o.form) body = o.form;
  else if (o.body !== undefined) { headers["Content-Type"] = "application/json"; body = JSON.stringify(o.body); }
  return [`${API}${path}${q}`, { method: o.method ?? (body ? "POST" : "GET"), headers, body, signal: o.signal, credentials: "include" }];
}

/** fetch with automatic one-time refresh+retry on 401; if refresh fails the session is over. */
export async function request(path: string, o: Opts = {}): Promise<Response> {
  let res: Response;
  const used = accessToken;   // the token this request was sent with
  try { res = await fetch(...build(path, o)); }
  catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "network", "Can't reach Guruji. Please check your internet connection.");
  }
  if (res.status === 401 && o.auth !== false) {
    const err = await toError(res.clone());
    if (err.code === "token_expired" || err.code === "unauthorized") {
      // a parallel request may already have refreshed while this one was in flight: then just retry, don't refresh again
      const fresh = accessToken && accessToken !== used ? true : await refreshSession();
      if (fresh) res = await fetch(...build(path, o));
      else { accessToken = null; authLostHandler?.(); throw new ApiError(401, "session_expired", "Your session has expired. Please log in again."); }
    }
  }
  if (!res.ok) throw await toError(res);
  return res;
}

export async function api<T = unknown>(path: string, o: Opts = {}): Promise<T> {
  const res = await request(path, o);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
export const apiBlob = async (path: string, o: Opts = {}) => (await request(path, o)).blob();
