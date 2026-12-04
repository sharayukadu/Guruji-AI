import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Captions, Headphones, LifeBuoy, Loader2, Mic, MicOff, Pause, Play, PhoneOff, Keyboard, RotateCw } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { MicError, requestMic, VoiceClient, type MicProblem } from "@/lib/voice";
import { langName } from "@/lib/text";
import { useAuth } from "@/context/AuthContext";
import { Button, cx } from "@/components/ui";
import type { TicketResponse, VoiceState } from "@/lib/types";

interface Props { open: boolean; chatId: string | null; onClose: () => void; onFinished: (conversationId: string | null) => void }
type Line = { id: number; role: "user" | "assistant"; text: string };
type Problem = { kind: MicProblem | "api" | "connection" | "ticket" | "origin"; message: string } | null;

const STATE_TEXT: Record<VoiceState, string> = {
  idle: "Getting ready…", connecting: "Connecting to Guruji…", listening: "Listening… go ahead and speak", speaking: "Guruji is speaking",
  paused: "Paused. Guruji can't hear you", reconnecting: "Reconnecting…", ended: "Conversation ended", error: "Something went wrong",
};

export function VoiceMode({ open, chatId, onClose, onFinished }: Props) {
  const { settings } = useAuth();
  const [state, setState] = useState<VoiceState>("idle");
  const [problem, setProblem] = useState<Problem>(null);
  const [ticket, setTicket] = useState<TicketResponse | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [showText, setShowText] = useState(false);
  const [support, setSupport] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const client = useRef<VoiceClient | null>(null);
  const convId = useRef<string | null>(chatId);
  const lineId = useRef(0);
  const transcriptEnd = useRef<HTMLDivElement>(null);
  const finished = useRef(false);
  const run = useRef(0);   // guards against a stale start finishing after close

  const finish = useCallback((id: string | null) => {
    if (finished.current) return; finished.current = true;
    onFinished(id ?? convId.current);
  }, [onFinished]);

  const begin = useCallback(async () => {
    const my = ++run.current;
    finished.current = false; convId.current = chatId;
    setProblem(null); setLines([]); setSupport(null); setNote(null); setSeconds(0); setState("connecting"); setTicket(null);
    let stream: MediaStream;
    try { stream = await requestMic(); }
    catch (e) { if (my !== run.current) return; const m = e as MicError; setProblem({ kind: m.kind ?? "other", message: m.message }); setState("error"); return; }
    if (my !== run.current) { stream.getTracks().forEach((t) => t.stop()); return; }
    let t: TicketResponse;
    try { t = await api<TicketResponse>("/voice/ticket", { method: "POST", body: { language: settings?.response_language, conversation_id: chatId } }); }
    catch (e) { stream.getTracks().forEach((x) => x.stop()); if (my !== run.current) return; setProblem({ kind: "api", message: e instanceof ApiError ? e.message : "Couldn't start the voice session." }); setState("error"); return; }
    if (my !== run.current) { stream.getTracks().forEach((x) => x.stop()); return; }
    setTicket(t);
    const c = new VoiceClient({
      onState: (s) => setState(s),
      onTranscript: (role, text) => setLines((l) => {
        const last = l[l.length - 1];
        if (last && last.role === role) return [...l.slice(0, -1), { ...last, text: (last.text + " " + text).replace(/\s+/g, " ").trim() }];
        return [...l, { id: ++lineId.current, role, text }];
      }),
      onInterrupted: () => {},
      onConversation: (id) => { convId.current = id; },
      onSupport: (m) => setSupport(m),
      onLimit: (m) => setNote(m),
      onError: (code, message) => { setProblem({ kind: code === "ticket" || code === "origin" ? code : "connection", message }); setState("error"); },
      onEnded: (info) => { setState("ended"); finish(info.conversationId); },
      onLevel: (i, o) => setLevel(Math.min(1, Math.max(i, o) * 3.2)),
    });
    client.current = c;
    try { await c.start(t, stream); }
    catch { setProblem({ kind: "other", message: "The audio couldn't be started on this device." }); setState("error"); stream.getTracks().forEach((x) => x.stop()); }
  }, [chatId, settings?.response_language, finish]);

  useEffect(() => {
    if (!open) return;
    begin();
    return () => { run.current++; const c = client.current; client.current = null; if (c) c.end(); };
  }, [open, begin]);

  // session clock
  useEffect(() => {
    if (!open || state === "idle" || state === "connecting" || state === "ended" || state === "error") return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [open, state]);
  useEffect(() => { transcriptEnd.current?.scrollIntoView({ block: "end" }); }, [lines, showText]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const paused = state === "paused";
  const togglePause = () => { if (!client.current) return; if (paused) { client.current.resume(); setState("listening"); } else { client.current.pause(); setState("paused"); } };
  const end = async () => {
    const c = client.current; client.current = null; run.current++;
    if (c) await c.end();
    finish(convId.current); onClose();
  };
  const close = () => { run.current++; const c = client.current; client.current = null; c?.end(); onClose(); };

  if (!open) return null;
  const mm = String(Math.floor(seconds / 60)).padStart(1, "0"), ss = String(seconds % 60).padStart(2, "0");
  const speaking = state === "speaking", listening = state === "listening";
  const scale = 1 + (speaking || listening ? level * 0.28 : 0);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Voice conversation" className="fixed inset-0 z-[100] flex flex-col bg-bg">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_38%,var(--accent-soft),transparent_70%)]" />
      <header className="relative flex items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2 text-sm text-muted">
          <span className={cx("h-2 w-2 rounded-full", state === "error" ? "bg-bad" : paused ? "bg-warn" : "bg-ok")} />
          <span data-testid="voice-clock">{mm}:{ss}</span>
          {ticket && <span className="hidden sm:inline">· {ticket.voice.name} · {langName[ticket.language]}</span>}
        </div>
        <button onClick={() => setShowText((v) => !v)} aria-pressed={showText} className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-tint", showText ? "bg-tint text-accent" : "text-muted")}>
          <Captions size={17} />{showText ? "Hide transcript" : "Show transcript"}
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center px-5 text-center">
        {problem ? <ProblemPanel p={problem} onRetry={begin} onTyping={close} /> : (
          <>
            <div className={cx("relative grid place-items-center transition-[height] duration-300", showText ? "h-36" : "h-64")}>
              {(speaking || listening) && <span className="absolute h-40 w-40 rounded-full bg-accent/25" style={{ animation: "ripple 2.2s ease-out infinite" }} />}
              <div data-testid="voice-orb" data-state={state}
                className={cx("grid place-items-center rounded-full bg-gradient-to-br from-accent to-[#b7a2ff] shadow-soft transition-transform duration-100", showText ? "h-24 w-24" : "h-40 w-40", state === "connecting" || state === "reconnecting" ? "opacity-70" : "")}
                style={{ transform: `scale(${scale})`, animation: !speaking && !listening ? "orb-breathe 3.2s ease-in-out infinite" : undefined }}>
                {state === "connecting" || state === "reconnecting" ? <Loader2 className="animate-spin text-white" size={showText ? 30 : 44} />
                  : paused ? <Pause className="text-white" size={showText ? 30 : 44} /> : <Mic className="text-white" size={showText ? 30 : 44} />}
              </div>
            </div>
            <p aria-live="polite" data-testid="voice-status" className="mt-4 text-xl font-bold">{STATE_TEXT[state]}</p>
            <p className="mt-1 max-w-sm text-sm text-muted">
              {speaking ? "Just start talking if you want to interrupt." : listening ? "Speak naturally. Guruji answers when you pause." : paused ? "Tap resume when you're ready." : " "}
            </p>
            {note && <p role="status" className="mt-3 max-w-md rounded-ctl bg-warn-soft px-3 py-2 text-sm text-warn">{note}</p>}
            {support && (
              <div role="status" className="mt-4 flex max-w-md items-start gap-3 rounded-card border border-line bg-surface p-4 text-left shadow-soft">
                <LifeBuoy className="mt-0.5 shrink-0 text-accent" size={20} /><p className="text-sm">{support}</p>
              </div>
            )}
            {showText && (
              <div data-testid="voice-transcript" className="mt-4 max-h-[38dvh] w-full max-w-xl space-y-2 overflow-y-auto rounded-card border border-line bg-surface p-3 text-left shadow-soft">
                {lines.length === 0 && <p className="py-4 text-center text-sm text-muted">The conversation will appear here as you talk.</p>}
                {lines.map((l) => (
                  <p key={l.id} className={cx("rounded-ctl px-3 py-2 text-sm", l.role === "user" ? "ml-8 bg-tint" : "mr-8 bg-soft")}>
                    <span className="mb-0.5 block text-xs font-bold text-muted">{l.role === "user" ? "You" : "Guruji"}</span>{l.text}
                  </p>
                ))}
                <div ref={transcriptEnd} />
              </div>
            )}
          </>
        )}
      </div>

      <footer className="relative flex flex-col items-center gap-3 px-4 pb-6 pt-2" style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
        {!problem && (
          <div className="flex items-center gap-5">
            <button onClick={togglePause} disabled={!ticket || state === "connecting" || state === "reconnecting"} aria-label={paused ? "Resume" : "Pause"}
              className="grid h-14 w-14 place-items-center rounded-full border border-line bg-surface shadow-soft hover:bg-tint disabled:opacity-50">
              {paused ? <Play size={22} className="text-accent" /> : <Pause size={22} />}
            </button>
            <button onClick={end} aria-label="End conversation" className="inline-flex h-14 items-center gap-2 rounded-full bg-bad px-6 font-bold text-white shadow-soft hover:opacity-90">
              <PhoneOff size={20} />End
            </button>
          </div>
        )}
        {!problem && <p className="flex items-center gap-1.5 text-xs text-muted"><Headphones size={14} />Headphones work best — they stop Guruji hearing itself.</p>}
        {problem && <Button variant="secondary" onClick={close}>Close</Button>}
      </footer>
    </div>, document.body);
}

function ProblemPanel({ p, onRetry, onTyping }: { p: NonNullable<Problem>; onRetry: () => void; onTyping: () => void }) {
  const denied = p.kind === "denied", none = p.kind === "no-device", unsupported = p.kind === "unsupported";
  const title = denied ? "Microphone is blocked" : none ? "No microphone found" : unsupported ? "Voice isn't supported here" : "Voice couldn't start";
  return (
    <div role="alert" className="max-w-md rounded-card border border-line bg-surface p-6 text-center shadow-soft">
      <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-bad-soft text-bad"><MicOff size={26} /></div>
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mt-1.5 text-sm text-muted">{p.message}</p>
      {denied && <ol className="mt-3 list-decimal space-y-1 pl-5 text-left text-sm text-muted"><li>Click the lock or tune icon next to the web address.</li><li>Set Microphone to <b>Allow</b>.</li><li>Come back and press Try again.</li></ol>}
      {none && <p className="mt-3 text-sm text-muted">Plug in or enable a microphone, then try again.</p>}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {!unsupported && <Button onClick={onRetry}><RotateCw size={16} />Try again</Button>}
        <Button variant="secondary" onClick={onTyping}><Keyboard size={16} />Use typing instead</Button>
      </div>
    </div>
  );
}
