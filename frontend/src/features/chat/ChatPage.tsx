import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { streamSSE, type SSEEvent } from "@/lib/sse";
import type { Conversation, ConversationDetail, Message } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { Button, PageLoader } from "@/components/ui";
import { MessageBubble, type UiMessage } from "./MessageBubble";
import { Composer } from "./Composer";
import { Welcome } from "./Welcome";
import { useReadAloud } from "./useReadAloud";
const VoiceMode = lazy(() => import("../voice/VoiceMode").then((m) => ({ default: m.VoiceMode })));

const toUi = (m: Message): UiMessage => ({ id: m.id, role: m.role, content: m.content, feedback: m.feedback, voice: m.input_mode === "voice" });
let tmp = 0; const tmpId = () => `tmp-${++tmp}`;

export function ChatPage() {
  const { id } = useParams(); const loc = useLocation(); const nav = useNavigate();
  const { user, settings } = useAuth(); const toast = useToast(); const qc = useQueryClient();
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [text, setText] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [missing, setMissing] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const localId = useRef<string | null>(null);        // chat we created/are streaming in (don't reload it from the server)
  const scroller = useRef<HTMLDivElement>(null); const stick = useRef(true);
  const lang = settings?.response_language ?? "en";
  const read = useReadAloud(lang, settings?.speaking_speed ?? 1);

  useEffect(() => { document.title = "Guruji AI"; }, []);

  // New Chat (/chat) => clean slate; /chat/:id => load history (unless we just created it ourselves)
  useEffect(() => {
    if (!id) { abort.current?.abort(); localId.current = null; setMessages([]); setMissing(false); setStreaming(false); read.stop(); return; }
    if (localId.current === id) return;
    let alive = true; setLoading(true); setMissing(false); read.stop();
    api<ConversationDetail>(`/chats/${id}`).then((d) => { if (!alive) return; setMessages(d.messages.map(toUi)); document.title = `${d.title} — Guruji AI`; })
      .catch((e) => { if (alive) { if (e instanceof ApiError && e.status === 404) setMissing(true); else toast("error", e.message); } })
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, loc.key]);

  useEffect(() => { const el = scroller.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [messages]);
  const onScroll = () => { const el = scroller.current; if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; };

  const patch = useCallback((mid: string, p: Partial<UiMessage>) => setMessages((ms) => ms.map((m) => (m.id === mid ? { ...m, ...p } : m))), []);

  /** shared SSE handler for send + regenerate */
  const run = useCallback(async (path: string, body: unknown, aId: string, uTmp?: string) => {
    const ctrl = new AbortController(); abort.current = ctrl; setStreaming(true); stick.current = true;
    let userId: string | undefined; let finished = false; let gotError = false; let sawText = false;
    const onEvent = (e: SSEEvent) => {
      if (e.event === "user_message") { userId = e.data.id; if (uTmp) patch(uTmp, { id: e.data.id }); }
      else if (e.event === "delta") { sawText = true; setMessages((ms) => ms.map((m) => (m.id === aId ? { ...m, content: m.content + e.data.text } : m))); }
      else if (e.event === "done") { finished = true; patch(aId, { id: e.data.message_id, streaming: false }); qc.invalidateQueries({ queryKey: ["chats"] }); }
      else if (e.event === "error") { gotError = true; patch(aId, { streaming: false, error: e.data.message, retryId: userId ?? undefined, content: "" }); }
    };
    try { await streamSSE(path, body, onEvent, ctrl.signal); }
    catch (err) {
      if ((err as Error).name === "AbortError") { patch(aId, { streaming: false, stopped: sawText || true, retryId: userId }); setMessages((ms) => ms.map((m) => (m.id === aId && !m.content ? { ...m, stopped: true } : m))); }
      else {
        // failed before anything was saved: take the bubbles back and return the text to the box
        const e = err as ApiError; toast("error", e.message || "Couldn't reach Guruji.");
        setMessages((ms) => ms.filter((m) => m.id !== aId && m.id !== uTmp));
        if (uTmp) { const orig = (body as { content?: string } | undefined)?.content; if (orig) setText(orig); }
      }
    } finally {
      setStreaming(false); abort.current = null;
      if (!finished && !gotError) setMessages((ms) => ms.map((m) => (m.id === aId && m.streaming ? { ...m, streaming: false } : m)));
    }
  }, [patch, qc, toast]);

  const send = useCallback(async (content: string, mode: "text" | "voice" = "text") => {
    const body = content.trim(); if (!body || streaming) return;
    setText("");
    let cid = id;
    if (!cid) {
      try {
        const c = await api<Conversation>("/chats", { method: "POST", body: {} });
        cid = c.id; localId.current = cid; nav(`/chat/${cid}`, { replace: true });
      } catch (e) { toast("error", (e as Error).message); setText(body); return; }
    } else localId.current = cid;
    const uTmp = tmpId(), aId = tmpId();
    setMessages((ms) => [...ms, { id: uTmp, role: "user", content: body, feedback: 0 }, { id: aId, role: "assistant", content: "", feedback: 0, streaming: true }]);
    await run(`/chats/${cid}/messages`, { content: body, input_mode: mode }, aId, uTmp);
  }, [id, nav, run, streaming, toast]);

  const regenerate = useCallback(async (m: UiMessage) => {
    if (!id || streaming) return;
    // an unanswered question (error/stopped) is retried via its user message; a finished answer via itself
    const target = m.retryId ?? m.id; if (target.startsWith("tmp-")) return;
    setMessages((ms) => ms.map((x) => (x.id === m.id ? { ...x, content: "", error: undefined, stopped: false, streaming: true, feedback: 0, id: m.id } : x)));
    await run(`/chats/${id}/messages/${target}/regenerate`, undefined, m.id);
  }, [id, run, streaming]);

  const copy = useCallback(async (m: UiMessage) => {
    try { await navigator.clipboard.writeText(m.content); toast("success", "Copied to clipboard"); }
    catch { toast("error", "Couldn't copy. Select the text and copy it manually."); }
  }, [toast]);

  const feedback = useCallback(async (m: UiMessage, v: -1 | 1) => {
    if (!id) return; const next = m.feedback === v ? 0 : v; const prev = m.feedback; patch(m.id, { feedback: next });
    try { await api(`/chats/${id}/messages/${m.id}/feedback`, { method: "PUT", body: { value: next } }); if (next !== 0) toast("success", "Thanks for the feedback!"); }
    catch (e) { patch(m.id, { feedback: prev }); toast("error", (e as Error).message); }
  }, [id, patch, toast]);

  if (!user) return null;
  if (missing) return (
    <div className="grid h-full place-items-center p-6 text-center"><div className="space-y-3"><div className="text-4xl">🔎</div><h1 className="text-xl font-bold">We couldn't find that chat</h1>
      <p className="text-sm text-muted">It may have been deleted.</p><Button onClick={() => nav("/chat")}>Start a new chat</Button></div></div>);
  if (loading) return <PageLoader />;

  const empty = messages.length === 0;
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  return (
    <div className="flex h-full flex-col">
      <div ref={scroller} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto" data-testid="conversation">
        {empty ? <Welcome user={user} disabled={streaming} onPick={(t) => send(t)} /> : (
          <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6" role="log" aria-live="polite" aria-label="Conversation">
            {messages.map((m) => (
              <MessageBubble key={m.id} m={m} isLast={m === lastAssistant} busy={streaming}
                readState={read.playing === m.id ? "playing" : read.loading === m.id ? "loading" : "idle"}
                onCopy={copy} onRead={(x) => read.toggle(x.id, x.content)} onRegenerate={regenerate} onFeedback={feedback} />
            ))}
          </div>
        )}
      </div>
      <Composer value={text} onChange={setText} onSend={() => send(text)} onStop={() => abort.current?.abort()} streaming={streaming}
        defaultLang={lang} autoFocusKey={id ?? loc.key} onVoiceMode={() => { read.stop(); setVoiceOpen(true); }} />
      {voiceOpen && <Suspense fallback={null}><VoiceMode open={voiceOpen} chatId={id ?? null} onClose={() => setVoiceOpen(false)}
        onFinished={(convId) => { qc.invalidateQueries({ queryKey: ["chats"] }); if (convId) { localId.current = null; if (convId === id) { api<ConversationDetail>(`/chats/${convId}`).then((d) => setMessages(d.messages.map(toUi))); } else nav(`/chat/${convId}`); } }} /></Suspense>}
    </div>
  );
}
