import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardCheck, Lightbulb, RotateCcw, Sparkles, X, XCircle } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button, ConfirmDialog, Field, Input, Segmented, Select, cx } from "@/components/ui";
import type { ActivityBody, Difficulty, Options, Practice, Quiz, QuizResult } from "@/lib/types";

type Tab = "practice" | "quiz";
const COUNTS = [3, 5, 10, 15, 20];
const DIFF: { value: Difficulty; label: string }[] = [{ value: "easy", label: "Easy" }, { value: "medium", label: "Medium" }, { value: "hard", label: "Hard" }];
const LETTERS = ["A", "B", "C", "D"];

export function PracticeQuizPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("practice");
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Practice &amp; Quiz</h1>
        <p className="mt-1 text-muted">{user?.role === "student" ? "Sharpen what you know, one question at a time." : "Generate questions on any topic, at any level."}</p>
        <Segmented<Tab> className="mt-6 max-w-sm" label="Practice or Quiz" value={tab} onChange={setTab}
          options={[{ value: "practice", label: "Practice" }, { value: "quiz", label: "Quiz" }]} />
        <p className="mt-3 text-sm text-muted">{tab === "practice" ? "See answers and explanations right away." : "Answer first, then see your score and review."}</p>
        <div className="mt-5">{tab === "practice" ? <PracticeTab key="p" /> : <QuizTab key="q" />}</div>
      </div>
    </div>
  );
}

/* ---------------- shared form ---------------- */
function SetupForm({ cta, loading, error, onSubmit }: { cta: string; loading: boolean; error: string | null; onSubmit: (b: ActivityBody) => void }) {
  const { user } = useAuth();
  const opts = useQuery({ queryKey: ["options"], queryFn: () => api<Options>("/meta/options", { auth: false }), staleTime: Infinity }).data;
  const [subject, setSubject] = useState(""); const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium"); const [count, setCount] = useState(5);
  const [cls, setCls] = useState(""); const [touched, setTouched] = useState(false);
  const showClass = user?.role !== "student";   // students always use their saved class
  const bad = !subject.trim() || !topic.trim();
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); setTouched(true); if (bad) return;
    onSubmit({ subject: subject.trim(), topic: topic.trim(), difficulty, num_questions: count, ...(showClass && cls ? { class_level: Number(cls) } : {}) });
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-card border border-line bg-surface p-4 shadow-soft sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subject" htmlFor="pq-subject" error={touched && !subject.trim() ? "Enter a subject." : undefined}><Input id="pq-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Science" maxLength={100} /></Field>
        <Field label="Topic" htmlFor="pq-topic" error={touched && !topic.trim() ? "Enter a topic." : undefined}><Input id="pq-topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Photosynthesis" maxLength={100} /></Field>
      </div>
      <Field label="Difficulty"><Segmented<Difficulty> label="Difficulty" value={difficulty} onChange={setDifficulty} options={DIFF} /></Field>
      <Field label="Number of questions"><Segmented<number> label="Number of questions" value={count} onChange={setCount} options={COUNTS.map((n) => ({ value: n, label: String(n) }))} /></Field>
      {showClass && (
        <Field label="Class" optional htmlFor="pq-class" hint="Pick a class to match the questions to that level.">
          <Select id="pq-class" value={cls} onChange={(e) => setCls(e.target.value)}>
            <option value="">Any class</option>{(opts?.classes ?? Array.from({ length: 12 }, (_, i) => i + 1)).map((c) => <option key={c} value={c}>Class {c}</option>)}
          </Select>
        </Field>
      )}
      {error && <p role="alert" className="rounded-ctl bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
      <Button type="submit" size="lg" loading={loading} className="w-full sm:w-auto"><Sparkles size={18} />{loading ? "Creating your questions…" : cta}</Button>
      {loading && <p className="text-sm text-muted">This can take up to 15 seconds.</p>}
    </form>
  );
}

const errMsg = (e: unknown) => e instanceof ApiError ? (e.code === "bad_ai_output" ? "Guruji couldn't put those questions together. Please try again." : e.message) : "Something went wrong. Please try again.";

/* ---------------- Practice ---------------- */
function PracticeTab() {
  const [data, setData] = useState<Practice | null>(null);
  const [loading, setLoading] = useState(false); const [err, setErr] = useState<string | null>(null);
  const go = async (b: ActivityBody) => { setLoading(true); setErr(null); try { setData(await api<Practice>("/practice", { method: "POST", body: b })); } catch (e) { setErr(errMsg(e)); } finally { setLoading(false); } };
  if (!data) return <SetupForm cta="Start practice" loading={loading} error={err} onSubmit={go} />;
  return <PracticeView p={data} onNew={() => setData(null)} />;
}

function PracticeView({ p, onNew }: { p: Practice; onNew: () => void }) {
  const [picked, setPicked] = useState<Record<number, number>>({});
  return (
    <div className="space-y-4">
      <Header title={`${p.subject} · ${p.topic}`} meta={`${p.questions.length} questions · ${p.difficulty}`} onNew={onNew} />
      {p.questions.map((q, qi) => {
        const sel = picked[q.index]; const done = sel !== undefined;
        return (
          <section key={q.index} className="rounded-card border border-line bg-surface p-4 shadow-soft sm:p-5" aria-label={`Question ${qi + 1}`}>
            <h3 className="font-bold"><span className="mr-2 text-accent">{qi + 1}.</span>{q.question}</h3>
            <div className="mt-3 grid gap-2">
              {q.options.map((o, oi) => {
                const right = oi === q.correct_index, mine = oi === sel;
                return (
                  <button key={oi} disabled={done} onClick={() => setPicked((s) => ({ ...s, [q.index]: oi }))} data-state={done ? (right ? "correct" : mine ? "wrong" : "idle") : "idle"}
                    className={cx("flex items-center gap-3 rounded-ctl border px-3.5 py-2.5 text-left text-sm transition", !done && "border-line hover:border-accent hover:bg-tint",
                      done && right && "border-ok bg-ok-soft", done && mine && !right && "border-bad bg-bad-soft", done && !right && !mine && "border-line opacity-60")}>
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-tint text-xs font-bold text-accent">{LETTERS[oi]}</span>
                    <span className="flex-1">{o}</span>
                    {done && right && <CheckCircle2 size={18} className="text-ok" />}{done && mine && !right && <XCircle size={18} className="text-bad" />}
                  </button>
                );
              })}
            </div>
            {done ? (
              <div className="mt-3 flex gap-2 rounded-ctl bg-tint px-3.5 py-3 text-sm"><Lightbulb size={18} className="mt-0.5 shrink-0 text-accent" /><p><b>{sel === -1 ? "Answer: " + LETTERS[q.correct_index] + ". " : sel === q.correct_index ? "Correct! " : "Not quite. "}</b>{q.explanation}</p></div>
            ) : (
              <button onClick={() => setPicked((s) => ({ ...s, [q.index]: -1 }))} className="mt-3 text-sm font-semibold text-accent hover:underline">Show answer</button>
            )}
          </section>
        );
      })}
      <div className="pt-2"><Button variant="secondary" onClick={onNew}><RotateCcw size={16} />New practice set</Button></div>
    </div>
  );
}

function Header({ title, meta, onNew }: { title: string; meta: string; onNew: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div><h2 className="text-lg font-bold">{title}</h2><p className="text-sm capitalize text-muted">{meta}</p></div>
      <Button variant="ghost" size="sm" onClick={onNew}><ArrowLeft size={16} />Change topic</Button>
    </div>
  );
}

/* ---------------- Quiz ---------------- */
function QuizTab() {
  const [quiz, setQuiz] = useState<Quiz | null>(null); const [result, setResult] = useState<QuizResult | null>(null);
  const [loading, setLoading] = useState(false); const [err, setErr] = useState<string | null>(null);
  const go = async (b: ActivityBody) => { setLoading(true); setErr(null); try { setQuiz(await api<Quiz>("/quizzes", { method: "POST", body: b })); } catch (e) { setErr(errMsg(e)); } finally { setLoading(false); } };
  const reset = () => { setQuiz(null); setResult(null); };
  if (!quiz) return <SetupForm cta="Start quiz" loading={loading} error={err} onSubmit={go} />;
  if (result) return <ResultView quiz={quiz} r={result} onNew={reset} />;
  return <QuizRunner quiz={quiz} onResult={setResult} onCancel={reset} />;
}

function QuizRunner({ quiz, onResult, onCancel }: { quiz: Quiz; onResult: (r: QuizResult) => void; onCancel: () => void }) {
  const n = quiz.questions.length;
  const [i, setI] = useState(0); const [ans, setAns] = useState<(number | null)[]>(() => Array(n).fill(null));
  const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const q = quiz.questions[i]; const answered = ans.filter((a) => a !== null).length;
  const submit = async () => {
    setBusy(true); setErr(null);
    try { onResult(await api<QuizResult>(`/quizzes/${quiz.id}/submit`, { method: "POST", body: { answers: ans } })); }
    catch (e) { setErr(errMsg(e)); setConfirm(false); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <Header title={`${quiz.subject} · ${quiz.topic}`} meta={`Question ${i + 1} of ${n} · ${answered} answered`} onNew={onCancel} />
      <div className="h-2 overflow-hidden rounded-full bg-tint" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={answered}><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(answered / n) * 100}%` }} /></div>
      <section className="rounded-card border border-line bg-surface p-4 shadow-soft sm:p-6" aria-label={`Question ${i + 1}`}>
        <h3 className="text-lg font-bold">{q.question}</h3>
        <div className="mt-4 grid gap-2" role="radiogroup" aria-label="Answer choices">
          {q.options.map((o, oi) => {
            const on = ans[i] === oi;
            return (
              <button key={oi} role="radio" aria-checked={on} onClick={() => setAns((a) => a.map((v, k) => (k === i ? (v === oi ? null : oi) : v)))}
                className={cx("flex items-center gap-3 rounded-ctl border px-3.5 py-3 text-left text-sm transition", on ? "border-accent bg-tint" : "border-line hover:border-accent hover:bg-tint/60")}>
                <span className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold", on ? "bg-accent text-accent-fg" : "bg-tint text-accent")}>{on ? <Check size={14} /> : LETTERS[oi]}</span>{o}
              </button>
            );
          })}
        </div>
      </section>
      <nav aria-label="Question navigation" className="flex flex-wrap items-center justify-center gap-1.5">
        {quiz.questions.map((_, k) => (
          <button key={k} onClick={() => setI(k)} aria-label={`Go to question ${k + 1}${ans[k] !== null ? " (answered)" : ""}`} aria-current={k === i}
            className={cx("h-8 w-8 rounded-full text-xs font-bold transition", k === i ? "bg-accent text-accent-fg" : ans[k] !== null ? "bg-tint2 text-accent" : "bg-tint text-muted hover:text-ink")}>{k + 1}</button>
        ))}
      </nav>
      {err && <p role="alert" className="rounded-ctl bg-bad-soft px-3 py-2 text-sm text-bad">{err}</p>}
      <div className="flex items-center justify-between gap-2">
        <Button variant="secondary" disabled={i === 0} onClick={() => setI(i - 1)}><ArrowLeft size={16} />Previous</Button>
        {i < n - 1 ? <Button onClick={() => setI(i + 1)}>Next<ArrowRight size={16} /></Button> : <Button onClick={() => setConfirm(true)}><ClipboardCheck size={16} />Submit quiz</Button>}
      </div>
      <ConfirmDialog open={confirm} title="Submit your quiz?" confirmLabel="Submit" danger={false} loading={busy} onConfirm={submit} onClose={() => setConfirm(false)}
        message={answered < n ? `You've answered ${answered} of ${n} questions. Unanswered ones count as skipped.` : `You've answered all ${n} questions.`} />
    </div>
  );
}

function ResultView({ quiz, r, onNew }: { quiz: Quiz; r: QuizResult; onNew: () => void }) {
  const R = 52, C = 2 * Math.PI * R; const pct = Math.round(r.percentage);
  const msg = useMemo(() => pct >= 80 ? "Excellent work!" : pct >= 50 ? "Good effort — a little more practice will help." : "Keep going — every attempt teaches something.", [pct]);
  return (
    <div className="space-y-5">
      <section className="flex flex-col items-center gap-4 rounded-card border border-line bg-surface p-6 text-center shadow-soft sm:flex-row sm:text-left">
        <div className="relative h-32 w-32 shrink-0" role="img" aria-label={`Score ${r.score} out of ${r.total}`}>
          <svg viewBox="0 0 120 120" className="-rotate-90"><circle cx="60" cy="60" r={R} fill="none" stroke="var(--accent-soft)" strokeWidth="11" />
            <circle cx="60" cy="60" r={R} fill="none" stroke="var(--accent)" strokeWidth="11" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - r.percentage / 100)} /></svg>
          <div className="absolute inset-0 grid place-items-center"><div><div data-testid="score" className="text-2xl font-extrabold">{r.score}/{r.total}</div><div className="text-xs text-muted">{pct}%</div></div></div>
        </div>
        <div><h2 className="text-xl font-bold">{msg}</h2><p className="mt-1 text-sm text-muted">{quiz.subject} · {quiz.topic}</p>
          <Button className="mt-4" onClick={onNew}><RotateCcw size={16} />Take another quiz</Button></div>
      </section>
      <h3 className="text-lg font-bold">Review</h3>
      {r.review.map((it, k) => (
        <section key={it.index} className="rounded-card border border-line bg-surface p-4 shadow-soft sm:p-5" aria-label={`Review question ${k + 1}`}>
          <div className="flex items-start gap-2">
            {it.correct ? <CheckCircle2 className="mt-0.5 shrink-0 text-ok" size={20} /> : <X className="mt-0.5 shrink-0 rounded-full bg-bad p-0.5 text-white" size={20} />}
            <h4 className="font-bold">{k + 1}. {it.question}</h4>
          </div>
          <div className="mt-3 grid gap-1.5">
            {it.options.map((o, oi) => {
              const right = oi === it.correct_index, mine = oi === it.selected;
              return <div key={oi} className={cx("flex items-center gap-2 rounded-ctl border px-3 py-2 text-sm", right ? "border-ok bg-ok-soft" : mine ? "border-bad bg-bad-soft" : "border-line opacity-70")}>
                <span className="font-bold text-muted">{LETTERS[oi]}</span><span className="flex-1">{o}</span>
                {right && <span className="text-xs font-semibold text-ok">Correct</span>}{mine && !right && <span className="text-xs font-semibold text-bad">Your answer</span>}</div>;
            })}
            {it.selected === null && <p className="text-xs font-semibold text-muted">You skipped this question.</p>}
          </div>
          <div className="mt-3 flex gap-2 rounded-ctl bg-tint px-3.5 py-3 text-sm"><Lightbulb size={18} className="mt-0.5 shrink-0 text-accent" /><p>{it.explanation}</p></div>
        </section>
      ))}
    </div>
  );
}
