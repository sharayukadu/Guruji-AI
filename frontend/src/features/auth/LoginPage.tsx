import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import type { AccountChoice, Role } from "@/lib/types";
import { Button, Field, Input, Segmented } from "@/components/ui";
import { roleLabel } from "@/components/illustrations";
import { AuthShell } from "./AuthShell";

const ROLE_KEY = "guruji-last-role";
const readRole = (): Role => { try { const v = localStorage.getItem(ROLE_KEY); if (v === "student" || v === "teacher" || v === "parent") return v; } catch { /* ignore */ } return "student"; };

export function LoginPage() {
  const { login, expired } = useAuth();
  const nav = useNavigate(); const loc = useLocation();
  const [role, setRole] = useState<Role>(readRole);
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [choices, setChoices] = useState<AccountChoice[] | null>(null);
  useEffect(() => { document.title = "Log in — Guruji AI"; }, []);

  async function submit(e?: FormEvent, accountId?: string) {
    e?.preventDefault(); setError(null);
    if (!email.trim() || !password) { setError("Please enter your email and password."); return; }
    setBusy(true);
    try {
      await login({ email: email.trim(), password, role, account_id: accountId });
      try { localStorage.setItem(ROLE_KEY, role); } catch { /* ignore */ }
      nav((loc.state as { from?: string } | null)?.from ?? "/chat", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === "multiple_accounts") setChoices(err.details as AccountChoice[]);
      else setError(err instanceof ApiError ? err.message : "Couldn't log in. Please try again.");
    } finally { setBusy(false); }
  }

  return (
    <AuthShell role={role}>
      <h1 className="text-2xl font-extrabold">Welcome back</h1>
      <p className="mt-1 text-sm text-muted">Log in to continue learning with Guruji.</p>
      {expired && <p role="status" className="mt-4 rounded-ctl bg-warn-soft px-3 py-2 text-sm text-warn">Your session expired. Please log in again.</p>}

      {choices ? (
        <div className="mt-5 space-y-3">
          <p className="text-sm font-semibold">Several accounts use this email. Which one is yours?</p>
          {choices.map((c) => (
            <button key={c.id} onClick={() => submit(undefined, c.id)} disabled={busy} className="flex w-full items-center justify-between rounded-ctl border border-line px-4 py-3 text-left font-semibold hover:border-accent hover:bg-tint">
              <span>{c.nickname || c.name}{c.nickname && <span className="ml-2 text-xs font-normal text-muted">{c.name}</span>}</span><span className="text-xs text-muted">{roleLabel[role]}</span>
            </button>
          ))}
          <Button variant="ghost" onClick={() => setChoices(null)}>Back</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
          <Segmented<Role> label="I am a" value={role} onChange={setRole} options={(["student", "teacher", "parent"] as Role[]).map((r) => ({ value: r, label: roleLabel[r] }))} />
          <Field label="Email" htmlFor="email"><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></Field>
          <Field label="Password" htmlFor="password">
            <div className="relative"><Input id="password" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-11" />
              <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
          </Field>
          {error && <p role="alert" className="rounded-ctl bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
          <Button type="submit" size="lg" className="w-full" loading={busy}>Log in as {roleLabel[role]}</Button>
          <p className="text-center text-sm text-muted">New to Guruji? <Link to="/signup" className="font-semibold text-accent hover:underline">Create an account</Link></p>
        </form>
      )}
    </AuthShell>
  );
}
