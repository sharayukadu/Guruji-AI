import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileText, Pencil, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useToast } from "@/context/ToastContext";
import { Button, ConfirmDialog, PageLoader, Segmented } from "@/components/ui";
import { MaterialChat } from "./MaterialChat";
import { fmtDate, SOURCE_LABEL, type MaterialDetailData } from "./types";

type Tab = "ask" | "content";

export function MaterialDetail() {
  const { id } = useParams(); const nav = useNavigate(); const toast = useToast(); const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("ask"); const [confirm, setConfirm] = useState(false);
  const q = useQuery({ queryKey: ["material", id], queryFn: () => api<MaterialDetailData>(`/study/materials/${id}`), retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2 });
  const del = useMutation({
    mutationFn: () => api(`/study/materials/${id}`, { method: "DELETE" }),
    onSuccess: () => { toast("success", "Material deleted."); qc.invalidateQueries({ queryKey: ["materials"] }); qc.removeQueries({ queryKey: ["material", id] }); nav("/study-material", { replace: true }); },
    onError: (e: Error) => { setConfirm(false); toast("error", e.message); },
  });
  const m = q.data;
  useEffect(() => { if (m) document.title = `${m.chapter} — Guruji AI`; }, [m]);
  useEffect(() => { setTab("ask"); }, [id]);

  if (q.isLoading) return <PageLoader />;
  if (q.isError || !m) return (
    <div className="grid h-full place-items-center p-6 text-center"><div className="space-y-3"><div className="text-4xl">🔎</div><h1 className="text-xl font-bold">We couldn't find that material</h1>
      <p className="text-sm text-muted">{q.error instanceof ApiError && q.error.status !== 404 ? q.error.message : "It may have been deleted."}</p><Button onClick={() => nav("/study-material")}>Back to My Study Material</Button></div></div>);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="border-b border-line px-4 pb-3 pt-4 sm:px-6">
        <div className="mx-auto max-w-4xl">
          <Link to="/study-material" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={16} />My Study Material</Link>
          <div className="mt-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <h1 className="break-words text-xl font-extrabold tracking-tight sm:text-2xl" data-testid="material-title">{m.chapter}</h1>
              <p className="text-sm text-muted">{m.subject} · Class {m.class_level} · {m.board} · {SOURCE_LABEL[m.source_type]}{m.pdf_page_count ? ` (${m.pdf_page_count} pages)` : ""}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => nav(`/study-material/${m.id}/edit`)}><Pencil size={15} />Edit</Button>
              <Button variant="secondary" size="sm" onClick={() => setConfirm(true)} className="hover:!border-bad hover:!text-bad"><Trash2 size={15} />Delete</Button>
            </div>
          </div>
          <Segmented<Tab> className="mt-3 max-w-xs" label="Material view" value={tab} onChange={setTab} options={[{ value: "ask", label: "Ask Guruji" }, { value: "content", label: "Content" }]} />
        </div>
      </header>
      <div className="min-h-0 flex-1">
        {tab === "ask" ? <MaterialChat key={m.id} material={m} /> : (
          <div className="h-full overflow-y-auto"><div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6" data-testid="material-content">
            <p className="text-xs text-muted">Saved {fmtDate(m.created_at)} · last updated {fmtDate(m.updated_at)} · {m.char_count.toLocaleString()} characters</p>
            {m.text && <section aria-label="Pasted text"><h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">Pasted text</h2>
              <div className="whitespace-pre-wrap break-words rounded-card border border-line bg-surface p-4 text-sm leading-relaxed">{m.text}</div></section>}
            {m.pdf_pages.length > 0 && <section aria-label="PDF text"><h2 className="mb-2 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-muted"><FileText size={15} />{m.pdf_filename ?? "PDF"}</h2>
              <div className="space-y-3">{m.pdf_pages.map((p, i) => p.trim() && (
                <div key={i} className="rounded-card border border-line bg-surface p-4"><p className="mb-1.5 text-xs font-bold text-accent">Page {i + 1}</p><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{p}</p></div>))}</div></section>}
          </div></div>
        )}
      </div>
      <ConfirmDialog open={confirm} title="Delete this material?" loading={del.isPending} confirmLabel="Delete"
        message={<>“{m.chapter}” and the questions you asked Guruji about it will be permanently deleted. This can't be undone.</>}
        onClose={() => setConfirm(false)} onConfirm={() => del.mutate()} />
    </div>
  );
}
