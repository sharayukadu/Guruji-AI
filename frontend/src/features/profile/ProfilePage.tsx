import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LogOut, Pencil } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { Avatar, Button, cx, Decor, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { heroSrc, roleLabel } from "@/components/illustrations";
import type { Options, User } from "@/lib/types";

const FALLBACK_BOARDS = ["Maharashtra State Board", "CBSE", "ICSE"];

export function ProfilePage() {
  const { user, logout } = useAuth(); const [edit, setEdit] = useState(false); const [out, setOut] = useState(false);
  if (!user) return null;
  const rows: [string, string][] = [["Name", user.name], ...(user.nickname ? [["Nickname", user.nickname] as [string, string]] : []), ["Email", user.email], ["Phone", user.phone || "Not added"]];
  if (user.student) rows.push(["Board", user.student.board], ["Class", `Class ${user.student.class_level}`], ["Medium", user.student.medium],
    ["Favourite subjects", user.student.preferred_subjects.join(", ") || "Not added"], ["Learning preferences", user.student.learning_preferences || "Not added"]);
  if (user.teacher) rows.push(["Board", user.teacher.board], ["Classes taught", user.teacher.teaching_classes.length ? user.teacher.teaching_classes.map((c) => `Class ${c}`).join(", ") : "Not added"]);
  return (
    <div className="relative h-full overflow-y-auto">
      <Decor src={heroSrc[user.role]} width={380} className="opacity-70" />
      <div className="relative mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{roleLabel[user.role]} Profile</h1>
        <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:gap-5">
          <Avatar role={user.avatar} size={96} className="ring-4" />
          <div className="text-center sm:text-left"><div className="text-xl font-bold">{user.nickname || user.name}</div><div className="text-sm text-muted">{roleLabel[user.role]} · {user.email}</div></div>
          <Button variant="secondary" className="sm:ml-auto" onClick={() => setEdit(true)}><Pencil size={16} />Edit Profile</Button>
        </div>
        <dl className="mt-6 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-soft" data-testid="profile-info">
          {rows.map(([k, v]) => <div key={k} className="grid gap-0.5 px-4 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4"><dt className="text-sm font-semibold text-muted">{k}</dt><dd className="text-sm font-medium [overflow-wrap:anywhere]">{v}</dd></div>)}
        </dl>
        <div className="mt-10 border-t border-line pt-6"><Button variant="secondary" onClick={() => setOut(true)} className="w-full sm:w-auto"><LogOut size={16} />Log out</Button></div>
      </div>
      {edit && <EditProfile user={user} onClose={() => setEdit(false)} />}
      <Modal open={out} onClose={() => setOut(false)} title="Log out?" footer={<><Button variant="secondary" onClick={() => setOut(false)}>Cancel</Button><Button onClick={() => logout()} data-autofocus>Log out</Button></>}>
        <p className="text-sm text-muted">You'll need to sign in again to continue.</p>
      </Modal>
    </div>
  );
}

function EditProfile({ user, onClose }: { user: User; onClose: () => void }) {
  const { setUser } = useAuth(); const toast = useToast();
  const opts = useQuery({ queryKey: ["options"], queryFn: () => api<Options>("/meta/options", { auth: false }), staleTime: Infinity }).data;
  const s = user.student, t = user.teacher;
  const [f, setF] = useState({ name: user.name, nickname: user.nickname ?? "", email: user.email, phone: user.phone ?? "", board: s?.board ?? t?.board ?? "", class_level: String(s?.class_level ?? ""), medium: s?.medium ?? "",
    subjects: s?.preferred_subjects.join(", ") ?? "", prefs: s?.learning_preferences ?? "", teaching: t?.teaching_classes ?? [] as number[] });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const boards = opts?.boards ?? FALLBACK_BOARDS, classes = opts?.classes ?? Array.from({ length: 12 }, (_, i) => i + 1);

  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    const fe: Record<string, string> = {};
    if (!f.name.trim()) fe.name = "Name can't be empty.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) fe.email = "Enter a valid email.";
    setFieldErr(fe); if (Object.keys(fe).length) return;
    const body: Record<string, unknown> = { name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim() || null };
    if (user.role === "student") Object.assign(body, { nickname: f.nickname.trim() || null, board: f.board, class_level: Number(f.class_level), medium: f.medium,
      preferred_subjects: f.subjects.split(",").map((x) => x.trim()).filter(Boolean), learning_preferences: f.prefs.trim() || null });
    if (user.role === "teacher") Object.assign(body, { board: f.board, teaching_classes: f.teaching });
    setBusy(true);
    try { setUser(await api<User>("/users/me", { method: "PATCH", body })); toast("success", "Profile updated."); onClose(); }
    catch (e) {
      if (e instanceof ApiError && Array.isArray(e.details)) { const m: Record<string, string> = {}; for (const d of e.details as { field: string; message: string }[]) m[d.field.split(".").pop() ?? d.field] = d.message; setFieldErr(m); }
      setErr(e instanceof ApiError ? e.message : "Couldn't save your changes.");
    } finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title="Edit Profile" wide footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button form="edit-profile" type="submit" loading={busy}>Save changes</Button></>}>
      <form id="edit-profile" onSubmit={save} noValidate className="space-y-4">
        <Field label="Name" htmlFor="ep-name" error={fieldErr.name}><Input id="ep-name" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={100} /></Field>
        {user.role === "student" && <Field label="Nickname" optional htmlFor="ep-nick"><Input id="ep-nick" value={f.nickname} onChange={(e) => set("nickname", e.target.value)} maxLength={50} /></Field>}
        <Field label="Email" htmlFor="ep-email" error={fieldErr.email}><Input id="ep-email" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></Field>
        <Field label="Phone" optional htmlFor="ep-phone" error={fieldErr.phone}><Input id="ep-phone" type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        {user.role !== "parent" && <Field label="Board" htmlFor="ep-board"><Select id="ep-board" value={f.board} onChange={(e) => set("board", e.target.value)}>{boards.map((b) => <option key={b}>{b}</option>)}</Select></Field>}
        {user.role === "student" && <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Class" htmlFor="ep-class"><Select id="ep-class" value={f.class_level} onChange={(e) => set("class_level", e.target.value)}>{classes.map((c) => <option key={c} value={c}>Class {c}</option>)}</Select></Field>
            <Field label="Medium" htmlFor="ep-medium"><Select id="ep-medium" value={f.medium} onChange={(e) => set("medium", e.target.value)}>{(opts?.mediums ?? [f.medium]).map((m) => <option key={m}>{m}</option>)}</Select></Field>
          </div>
          <Field label="Favourite subjects" optional htmlFor="ep-subj" hint="Separate with commas."><Input id="ep-subj" value={f.subjects} onChange={(e) => set("subjects", e.target.value)} /></Field>
          <Field label="Learning preferences" optional htmlFor="ep-prefs"><Textarea id="ep-prefs" rows={2} value={f.prefs} onChange={(e) => set("prefs", e.target.value)} maxLength={500} /></Field>
        </>}
        {user.role === "teacher" && (
          <Field label="Classes you teach" optional>
            <div className="flex flex-wrap gap-1.5">{classes.map((c) => { const on = f.teaching.includes(c);
              return <button key={c} type="button" aria-pressed={on} onClick={() => set("teaching", on ? f.teaching.filter((x) => x !== c) : [...f.teaching, c].sort((a, b) => a - b))}
                className={cx("h-9 min-w-9 rounded-full border px-2.5 text-sm font-semibold", on ? "border-accent bg-accent text-accent-fg" : "border-line hover:bg-tint")}>{c}</button>; })}</div>
          </Field>
        )}
        {err && <p role="alert" className="rounded-ctl bg-bad-soft px-3 py-2 text-sm text-bad">{err}</p>}
      </form>
    </Modal>
  );
}
