import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileUp, FileText, Save, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { Button, cx, Field, Input, PageLoader, Select, Textarea } from "@/components/ui";
import type { Options } from "@/lib/types";
import { fmtSize, MAX_CHARS, MAX_PDF_MB, MIN_CHARS, type MaterialDetailData } from "./types";

const OTHER = "__other__";

export function MaterialForm() {
  const { id } = useParams(); const editing = !!id;
  const { user } = useAuth(); const nav = useNavigate(); const toast = useToast(); const qc = useQueryClient();
  const opts = useQuery({ queryKey: ["options"], queryFn: () => api<Options>("/meta/options", { auth: false }), staleTime: Infinity }).data;
  const existing = useQuery({ queryKey: ["material", id], enabled: editing, queryFn: () => api<MaterialDetailData>(`/study/materials/${id}`) });

  const subjects = opts?.subjects ?? [];
  const [board, setBoard] = useState(""); const [cls, setCls] = useState("");
  const [subjectSel, setSubjectSel] = useState(""); const [custom, setCustom] = useState("");
  const [chapter, setChapter] = useState(""); const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null); const [keepPdf, setKeepPdf] = useState(true);
  const [touched, setTouched] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null); const seeded = useRef(false);

  // defaults: the user's own board / class (students) or board (teachers); editing loads the saved values
  useEffect(() => {
    if (seeded.current || !opts) return;
    if (editing) {
      const m = existing.data; if (!m) return;
      seeded.current = true;
      setBoard(m.board); setCls(String(m.class_level)); setChapter(m.chapter); setText(m.text ?? "");
      if (subjects.includes(m.subject)) setSubjectSel(m.subject); else { setSubjectSel(OTHER); setCustom(m.subject); }
    } else {
      seeded.current = true;
      const b = user?.student?.board ?? user?.teacher?.board; const c = user?.student?.class_level;
      if (b) setBoard((cur) => cur || b);          // never overwrite something the user already chose
      if (c) setCls((cur) => cur || String(c));
    }
  }, [opts, existing.data, editing, user, subjects]);

  const subject = subjectSel === OTHER ? custom.trim() : subjectSel;
  const pastedOk = text.trim().length >= MIN_CHARS;
  const hasPdf = !!file || (editing && keepPdf && !!existing.data?.pdf_filename);
  const noSource = !pastedOk && !hasPdf;
  const shortText = text.trim().length > 0 && !pastedOk && !hasPdf;
  const errs = {
    board: !board ? "Choose a board." : "", cls: !cls ? "Choose a class." : "", subject: !subject ? "Choose or enter a subject." : "",
    chapter: !chapter.trim() ? "Enter the chapter or topic name." : "",
    source: noSource ? (shortText ? `Add at least ${MIN_CHARS} characters of text, or upload a PDF.` : "Paste your study content, upload a PDF, or both.") : "",
  };
  const invalid = Object.values(errs).some(Boolean);

  const pick = (f: File | null) => {
    setFileErr(null);
    if (!f) return;
    if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") { setFileErr("Please choose a PDF file."); return; }
    if (f.size > MAX_PDF_MB * 1024 * 1024) { setFileErr(`That PDF is larger than ${MAX_PDF_MB} MB.`); return; }
    if (f.size === 0) { setFileErr("That file is empty."); return; }
    setFile(f);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setTouched(true); setErr(null);
    if (invalid) return;
    const fd = new FormData();
    fd.set("board", board); fd.set("class_level", cls); fd.set("subject", subject); fd.set("chapter", chapter.trim()); fd.set("text", text.trim());
    if (file) fd.set("pdf", file);
    if (editing && !file && !keepPdf) fd.set("remove_pdf", "true");
    setBusy(true);
    try {
      const saved = await api<MaterialDetailData>(editing ? `/study/materials/${id}` : "/study/materials", { method: editing ? "PUT" : "POST", form: fd });
      qc.invalidateQueries({ queryKey: ["materials"] }); qc.setQueryData(["material", saved.id], saved);
      toast("success", editing ? "Changes saved." : "Material saved to your library.");
      nav(`/study-material/${saved.id}`, { replace: true });
    } catch (e2) { setErr(e2 instanceof ApiError ? e2.message : "Couldn't save. Please try again."); }
    finally { setBusy(false); }
  };

  const title = editing ? "Edit material" : "Add study material";
  useEffect(() => { document.title = `${title} — Guruji AI`; }, [title]);
  if (editing && existing.isLoading) return <PageLoader />;
  if (editing && existing.isError) return (
    <div className="grid h-full place-items-center p-6 text-center"><div className="space-y-3"><div className="text-4xl">🔎</div><h1 className="text-xl font-bold">We couldn't find that material</h1>
      <p className="text-sm text-muted">It may have been deleted.</p><Button onClick={() => nav("/study-material")}>Back to My Study Material</Button></div></div>);

  const classes = opts?.classes ?? Array.from({ length: 12 }, (_, i) => i + 1);
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <Link to={editing ? `/study-material/${id}` : "/study-material"} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={16} />{editing ? "Back to material" : "My Study Material"}</Link>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-1 text-muted">Guruji will answer from what you save here. It stays private to your account.</p>

        <form onSubmit={submit} noValidate className="mt-6 space-y-5 rounded-card border border-line bg-surface p-4 shadow-soft sm:p-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Board" htmlFor="sm-board" error={touched ? errs.board : undefined}>
              <Select id="sm-board" value={board} onChange={(e) => setBoard(e.target.value)}><option value="">Select board</option>{(opts?.boards ?? []).map((b) => <option key={b}>{b}</option>)}</Select>
            </Field>
            <Field label="Class" htmlFor="sm-class" error={touched ? errs.cls : undefined}>
              <Select id="sm-class" value={cls} onChange={(e) => setCls(e.target.value)}><option value="">Select class</option>{classes.map((c) => <option key={c} value={c}>Class {c}</option>)}</Select>
            </Field>
            <Field label="Subject" htmlFor="sm-subject" error={touched ? errs.subject : undefined}>
              <Select id="sm-subject" value={subjectSel} onChange={(e) => setSubjectSel(e.target.value)}><option value="">Select subject</option>{subjects.map((s) => <option key={s}>{s}</option>)}<option value={OTHER}>Other…</option></Select>
            </Field>
          </div>
          {subjectSel === OTHER && <Field label="Subject name" htmlFor="sm-subject-other"><Input id="sm-subject-other" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. Sanskrit" maxLength={80} /></Field>}
          <Field label="Chapter or topic name" htmlFor="sm-chapter" error={touched ? errs.chapter : undefined}>
            <Input id="sm-chapter" value={chapter} onChange={(e) => setChapter(e.target.value)} placeholder="e.g. Chapter 5 — Photosynthesis" maxLength={160} />
          </Field>

          <fieldset className="space-y-4 rounded-ctl border border-dashed border-line p-3.5 sm:p-4" aria-describedby="sm-source-help">
            <legend className="px-1 text-sm font-semibold">Study content <span className="font-normal text-muted">— paste text, upload a PDF, or both</span></legend>
            <Field label="Paste text" optional htmlFor="sm-text" hint={`${text.length.toLocaleString()} / ${MAX_CHARS.toLocaleString()} characters`}>
              <Textarea id="sm-text" value={text} onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS))} rows={8} placeholder="Paste your notes, a textbook section or a worksheet here…" className="resize-y" />
            </Field>
            <div className="space-y-1.5">
              <span className="flex items-baseline justify-between text-sm font-semibold">Upload a PDF <span className="text-xs font-normal text-muted">Optional · up to {MAX_PDF_MB} MB</span></span>
              <input ref={fileRef} id="sm-pdf" type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="Upload a PDF" onChange={(e) => { pick(e.target.files?.[0] ?? null); e.target.value = ""; }} />
              {file ? (
                <div className="flex items-center gap-3 rounded-ctl border border-line bg-tint px-3.5 py-2.5 text-sm" data-testid="pdf-chosen"><FileText size={20} className="shrink-0 text-accent" />
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">{file.name}</p><p className="text-xs text-muted">{fmtSize(file.size)}{editing && existing.data?.pdf_filename ? " · replaces the saved PDF" : ""}</p></div>
                  <button type="button" onClick={() => setFile(null)} aria-label="Remove chosen PDF" className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface hover:text-bad"><Trash2 size={16} /></button></div>
              ) : editing && keepPdf && existing.data?.pdf_filename ? (
                <div className="flex items-center gap-3 rounded-ctl border border-line bg-tint px-3.5 py-2.5 text-sm" data-testid="pdf-saved"><FileText size={20} className="shrink-0 text-accent" />
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">{existing.data.pdf_filename}</p><p className="text-xs text-muted">Saved PDF{existing.data.pdf_page_count ? ` · ${existing.data.pdf_page_count} pages` : ""}</p></div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => fileRef.current?.click()}>Replace</Button>
                  <button type="button" onClick={() => setKeepPdf(false)} aria-label="Remove saved PDF" className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface hover:text-bad"><Trash2 size={16} /></button></div>
              ) : (
                <button type="button" onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0] ?? null); }}
                  className="flex w-full flex-col items-center gap-1 rounded-ctl border border-dashed border-line px-4 py-6 text-sm text-muted transition hover:border-accent hover:bg-tint">
                  <FileUp size={24} className="text-accent" /><span className="font-semibold text-ink">Choose a PDF</span><span className="text-xs">or drop it here · text PDFs only (scans aren't supported yet)</span>
                </button>
              )}
              {fileErr && <p role="alert" className="text-xs text-bad">{fileErr}</p>}
            </div>
            <p id="sm-source-help" className={cx("text-xs", touched && errs.source ? "text-bad" : "text-muted")} role={touched && errs.source ? "alert" : undefined}>
              {touched && errs.source ? errs.source : "You need at least one: pasted text or a PDF."}
            </p>
          </fieldset>

          {err && <p role="alert" className="rounded-ctl bg-bad-soft px-3 py-2 text-sm text-bad">{err}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" loading={busy}><Save size={18} />{busy ? (file ? "Reading your PDF…" : "Saving…") : editing ? "Save changes" : "Save to my library"}</Button>
            <Button type="button" variant="ghost" size="lg" disabled={busy} onClick={() => nav(editing ? `/study-material/${id}` : "/study-material")}>Cancel</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
