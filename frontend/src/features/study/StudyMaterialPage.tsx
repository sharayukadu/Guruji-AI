import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, FileText, Library, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { ageBand } from "@/lib/age";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { Avatar, Button, ConfirmDialog, cx, Decor, Input, Select, Spinner } from "@/components/ui";
import { heroSrc } from "@/components/illustrations";
import type { Options } from "@/lib/types";
import { fmtDate, SOURCE_LABEL, type MaterialListData, type MaterialSummary } from "./types";

const PAGE = 30;

export function StudyMaterialPage() {
  const { user } = useAuth(); const nav = useNavigate(); const toast = useToast(); const qc = useQueryClient();
  const band = ageBand(user);
  const opts = useQuery({ queryKey: ["options"], queryFn: () => api<Options>("/meta/options", { auth: false }), staleTime: Infinity }).data;
  const [q, setQ] = useState(""); const [dq, setDq] = useState("");
  const [board, setBoard] = useState(""); const [cls, setCls] = useState(""); const [subject, setSubject] = useState("");
  const [toDelete, setToDelete] = useState<MaterialSummary | null>(null);
  useEffect(() => { document.title = "My Study Material — Guruji AI"; }, []);
  useEffect(() => { const t = setTimeout(() => setDq(q.trim()), 300); return () => clearTimeout(t); }, [q]);

  const filtered = !!(dq || board || cls || subject);
  const list = useInfiniteQuery({
    queryKey: ["materials", dq, board, cls, subject],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api<MaterialListData>("/study/materials", { query: { q: dq, board, class_level: cls, subject, limit: PAGE, offset: pageParam } }),
    getNextPageParam: (last, pages) => { const n = pages.reduce((a, p) => a + p.items.length, 0); return n < last.total ? n : undefined; },
  });
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  const total = list.data?.pages[0]?.total ?? 0;
  const del = useMutation({
    mutationFn: (m: MaterialSummary) => api(`/study/materials/${m.id}`, { method: "DELETE" }),
    onSuccess: () => { setToDelete(null); toast("success", "Material deleted."); qc.invalidateQueries({ queryKey: ["materials"] }); },
    onError: (e: Error) => { setToDelete(null); toast("error", e.message); },
  });
  const clear = () => { setQ(""); setBoard(""); setCls(""); setSubject(""); };

  return (
    <div className="relative h-full overflow-y-auto">
      {user && items.length === 0 && !list.isLoading && !filtered && <Decor src={heroSrc[user.role]} width={420} />}
      <div className="relative mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">My Study Material <span className="only-young">📚</span></h1>
            <p className="mt-1 text-muted">{band === "young" ? "Keep your lessons here and ask Guruji about them." : "Save chapters and notes, then ask Guruji questions about them."}</p>
          </div>
          <Button onClick={() => nav("/study-material/new")} size="lg"><Plus size={18} />Add material</Button>
        </div>

        {(total > 0 || filtered) && (
          <div className="mt-6 grid gap-2.5 sm:grid-cols-[1fr_auto_auto_auto]" role="search">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chapter, subject or content" aria-label="Search study material" className="pl-10" maxLength={100} />
              {q && <button onClick={() => setQ("")} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted hover:bg-tint"><X size={15} /></button>}
            </div>
            <Select value={board} onChange={(e) => setBoard(e.target.value)} aria-label="Filter by board" className="sm:w-44"><option value="">All boards</option>{(opts?.boards ?? []).map((b) => <option key={b}>{b}</option>)}</Select>
            <Select value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Filter by class" className="sm:w-32"><option value="">All classes</option>{Array.from({ length: 12 }, (_, i) => i + 1).map((c) => <option key={c} value={c}>Class {c}</option>)}</Select>
            <Select value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Filter by subject" className="sm:w-44"><option value="">All subjects</option>{(opts?.subjects ?? []).map((s) => <option key={s}>{s}</option>)}</Select>
          </div>
        )}

        <div className="mt-6">
          {list.isLoading ? <div className="grid place-items-center py-16"><Spinner size={28} /></div>
            : list.isError ? <div role="alert" className="rounded-card border border-line bg-surface p-6 text-center"><p className="text-sm text-bad">{(list.error as Error).message}</p><Button className="mt-3" variant="secondary" onClick={() => list.refetch()}>Try again</Button></div>
            : items.length === 0 ? (filtered ? (
              <div className="rounded-card border border-line bg-surface p-8 text-center" data-testid="no-results">
                <Search className="mx-auto text-muted" size={28} /><h2 className="mt-3 font-bold">No materials match</h2>
                <p className="mt-1 text-sm text-muted">Try different words or clear the filters.</p><Button className="mt-4" variant="secondary" onClick={clear}>Clear search and filters</Button>
              </div>
            ) : (
              <div className="rounded-card border border-line bg-surface/95 p-8 text-center shadow-soft sm:p-10" data-testid="empty-library">
                {user && <Avatar role={user.avatar} size={band === "young" ? 88 : 72} className="mx-auto !ring-4 !ring-tint2" />}
                <h2 className="mt-4 text-xl font-bold">Your study library is empty</h2>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Add a chapter by pasting your notes or uploading a PDF. Guruji will answer questions from it, and only from it.</p>
                <Button className="mt-5" size="lg" onClick={() => nav("/study-material/new")}><Plus size={18} />Add your first material</Button>
              </div>
            )) : (
              <>
                <p className="mb-3 text-sm text-muted" aria-live="polite">{filtered ? `${total} result${total === 1 ? "" : "s"}` : `${total} item${total === 1 ? "" : "s"} in your library`}</p>
                <ul className="grid gap-3 sm:grid-cols-2" data-testid="material-list">
                  {items.map((m) => <Card key={m.id} m={m} onDelete={() => setToDelete(m)} />)}
                </ul>
                {list.hasNextPage && <div className="mt-5 text-center"><Button variant="secondary" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>Show more</Button></div>}
              </>
            )}
        </div>
      </div>
      <ConfirmDialog open={!!toDelete} title="Delete this material?" loading={del.isPending} confirmLabel="Delete"
        message={<>“{toDelete?.chapter}” and the questions you asked Guruji about it will be permanently deleted. This can't be undone.</>}
        onClose={() => setToDelete(null)} onConfirm={() => toDelete && del.mutate(toDelete)} />
    </div>
  );
}

function Card({ m, onDelete }: { m: MaterialSummary; onDelete: () => void }) {
  const Icon = m.source_type === "text" ? FileText : m.source_type === "pdf" ? Library : BookOpen;
  return (
    <li className="group relative rounded-card border border-line bg-surface p-4 shadow-soft transition hover:-translate-y-0.5 hover:border-accent">
      <Link to={`/study-material/${m.id}`} className="block rounded-card focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 after:absolute after:inset-0 after:content-['']" aria-label={`Open ${m.chapter}`}>
        <div className="flex items-start gap-3 pr-16">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-ctl bg-tint text-accent"><Icon size={20} /></span>
          <div className="min-w-0">
            <h2 className="truncate font-bold">{m.chapter}</h2>
            <p className="truncate text-sm text-muted">{m.subject} · Class {m.class_level} · {m.board}</p>
          </div>
        </div>
        <p className="mt-3 line-clamp-2 text-sm text-muted">{m.preview}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="rounded-full bg-tint px-2 py-0.5 font-semibold text-accent">{SOURCE_LABEL[m.source_type]}{m.pdf_page_count ? ` · ${m.pdf_page_count} p` : ""}</span>
          <span>Updated {fmtDate(m.updated_at)}</span>
        </div>
      </Link>
      <div className={cx("absolute right-2.5 top-2.5 z-10 flex gap-0.5")}>
        <Link to={`/study-material/${m.id}/edit`} aria-label={`Edit ${m.chapter}`} title="Edit" className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-tint hover:text-ink"><Pencil size={16} /></Link>
        <button onClick={onDelete} aria-label={`Delete ${m.chapter}`} title="Delete" className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-bad-soft hover:text-bad"><Trash2 size={16} /></button>
      </div>
    </li>
  );
}
