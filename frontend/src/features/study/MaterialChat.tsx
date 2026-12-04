import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Plus, Square } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { streamSSE, type SSEEvent } from "@/lib/sse";
import type { Conversation, ConversationDetail, Message } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { Avatar, Button, Select, Spinner } from "@/components/ui";
import { ageBand } from "@/lib/age";
import { MessageBubble, type UiMessage } from "../chat/MessageBubble";
import { useReadAloud } from "../chat/useReadAloud";
import type { MaterialSummary } from "./types";

const toUi = (m: Message): UiMessage => ({ id: m.id, role: m.role, content: m.content, feedback: m.feedback, voice: m.input_mode === "voice" });
let tmp = 0; const tmpId = () => `mtmp-${++tmp}`;

const STARTERS = {
  student: ["Summarize this chapter", "What are the key points?", "Explain the hardest idea in simple words", "Ask me 5 questions from this chapter"],
  teacher: ["Summarize this chapter", "List the key points to teach", "Write 5 questions from this chapter", "Suggest a short classroom activity based on it"],
  parent: ["Summarize this chapter", "Explain this chapter simply for my child", "What are the key points?", "Ask my child 5 questions from this chapter"],
};

/** Q&A about ONE saved material. Messages use the normal chat endpoints; the server grounds answers in the material. */
export function MaterialChat({ material }: { material: MaterialSummary }) {
  const { user, settings } = useAuth(); const toast = useToast();
  const [threads, setThreads] = useState<Conversation[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [text, setText] = useState(""); const [streaming, setStreaming] = useState(false); const [loading, setLoading] = useState(true);
  const abort = useRef<AbortController | null>(null); const live = useRef<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null); const stick = useRef(true); const box = useRef<HTMLTextAreaElement>(null);
  const read = useReadAloud(settings?.response_language ?? "en", settings?.speaking_speed ?? 1);
  const band = ageBand(user);

  const open = useCallback(async (tid: string) => {
    setLoading(true); read.stop();
    try { const d = await api<ConversationDetail>(`/chats/${tid}`); setThreadId(tid); live.current = null; setMessages(d.messages.map(toUi)); }
    catch (e) { toast("error", (e as Error).message); }
    finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast]);

  useEffect(() => {
    let alive = true; setLoading(true);
    api<Conversation[]>(`/study/materials/${material.id}/chats`).then(async (ts) => {
      if (!alive) return; setThreads(ts);
      if (ts[0]) await open(ts[0].id); else setLoading(false);
    }).catch((e) => { if (alive) { toast("error", e.message); setLoading(false); } });
    return () => { alive = false; abort.current?.abort(); read.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [material.id]);

  useEffect(() => { const el = scroller.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [messages]);
  const onScroll = () => { const el = scroller.current; if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; };
  useEffect(() => { const el = box.current; if (el) { el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight, 160) + "px"; } }, [text]);

  const patch = useCallback((id: string, p: Partial<UiMessage>) => setMessages((ms) => ms.map((m) => (m.id === id ? { ...m, ...p } : m))), []);

  const run = useCallback(async (path: string, body: unknown, aId: string, uTmp?: string) => {
    const ctrl = new AbortController(); abort.current = ctrl; setStreaming(true); stick.current = true;
    let userId: string | undefined; let finished = false; let gotError = false;
    const onEvent = (e: SSEEvent) => {
      if (e.event === "user_message") { userId = e.data.id; if (uTmp) patch(uTmp, { id: e.data.id }); }
      else if (e.event === "delta") setMessages((ms) => ms.map((m) => (m.id === aId ? { ...m, content: m.content + e.data.text } : m)));
      else if (e.event === "done") { finished = true; patch(aId, { id: e.data.message_id, streaming: false }); }
      else if (e.event === "error") { gotError = true; patch(aId, { streaming: false, error: e.data.message, retryId: userId, content: "" }); }
    };
    try { await streamSSE(path, body, onEvent, ctrl.signal); }
    catch (err) {
      if ((err as Error).name === "AbortError") patch(aId, { streaming: false, stopped: true, retryId: userId });
      else {
        toast("error", (err as ApiError).message || "Couldn't reach Guruji.");
        setMessages((ms) => ms.filter((m) => m.id !== aId && m.id !== uTmp));
        const orig = (body as { content?: string } | undefined)?.content; if (orig) setText(orig);
      }
    } finally {
      setStreaming(false); abort.current = null;
      if (!finished && !gotError) setMessages((ms) => ms.map((m) => (m.id === aId && m.streaming ? { ...m, streaming: false } : m)));
    }
  }, [patch, toast]);

  const send = useCallback(async (content: string) => {
    const body = content.trim(); if (!body || streaming) return;
    setText("");
    let tid = threadId;
    if (!tid) {
      try {
        const c = await api<Conversation>(`/study/materials/${material.id}/chats`, { method: "POST" });
        tid = c.id; live.current = tid; setThreadId(tid); setThreads((t) => [c, ...t]);
      } catch (e) { toast("error", (e as Error).message); setText(body); return; }
    }
    const uTmp = tmpId(), aId = tmpId();
    setMessages((ms) => [...ms, { id: uTmp, role: "user", content: body, feedback: 0 }, { id: aId, role: "assistant", content: "", feedback: 0, streaming: true }]);
    await run(`/chats/${tid}/messages`, { content: body, input_mode: "text" }, aId, uTmp);
  }, [material.id, run, streaming, threadId, toast]);

  const regenerate = useCallback(async (m: UiMessage) => {
    if (!threadId || streaming) return;
    const target = m.retryId ?? m.id; if (target.startsWith("mtmp-")) return;
    setMessages((ms) => ms.map((x) => (x.id === m.id ? { ...x, content: "", error: undefined, stopped: false, streaming: true, feedback: 0 } : x)));
    await run(`/chats/${threadId}/messages/${target}/regenerate`, undefined, m.id);
  }, [run, streaming, threadId]);

  const copy = useCallback(async (m: UiMessage) => {
    try { await navigator.clipboard.writeText(m.content); toast("success", "Copied to clipboard"); } catch { toast("error", "Couldn't copy. Select the text and copy it manually."); }
  }, [toast]);
  const feedback = useCallback(async (m: UiMessage, v: -1 | 1) => {
    if (!threadId) return; const next = m.feedback === v ? 0 : v; const prev = m.feedback; patch(m.id, { feedback: next });
    try { await api(`/chats/${threadId}/messages/${m.id}/feedback`, { method: "PUT", body: { value: next } }); if (next !== 0) toast("success", "Thanks for the feedback!"); }
    catch (e) { patch(m.id, { feedback: prev }); toast("error", (e as Error).message); }
  }, [patch, threadId, toast]);

  const fresh = () => { abort.current?.abort(); read.stop(); setThreadId(null); setMessages([]); setText(""); box.current?.focus(); };
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const starters = STARTERS[user?.role ?? "student"];
  if (!user) return null;

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="material-chat">
      {(threads.length > 1 || messages.length > 0) && (
        <div className="flex items-center gap-2 border-b border-line px-4 py-2">
          {threads.length > 1 ? (
            <Select value={threadId ?? ""} onChange={(e) => e.target.value && open(e.target.value)} aria-label="Earlier conversations about this material" className="max-w-xs !py-1.5">
              {!threadId && <option value="">New conversation</option>}
              {threads.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </Select>
          ) : <span className="text-xs text-muted">Answers come only from this material.</span>}
          <Button variant="secondary" size="sm" className="ml-auto" onClick={fresh} disabled={streaming}><Plus size={15} />New conversation</Button>
        </div>
      )}
      <div ref={scroller} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto" data-testid="material-conversation">
        {loading ? <div className="grid h-full place-items-center"><Spinner size={26} /></div> : messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center px-4 py-8 text-center">
            <Avatar role={user.avatar} size={band === "young" ? 84 : 68} className="!ring-4 !ring-tint2" />
            <h2 className="mt-4 text-xl font-extrabold tracking-tight sm:text-2xl">Ask about “{material.chapter}” <span className="only-young">🤔</span></h2>
            <p className="mt-1 text-sm text-muted">Guruji answers from your saved material. If it isn't in there, Guruji will tell you.</p>
            <div className="mt-6 grid w-full gap-2.5 text-left sm:grid-cols-2" role="list" aria-label="Suggested questions">
              {starters.map((p) => <button key={p} role="listitem" disabled={streaming} onClick={() => send(p)} className="rounded-card border border-line bg-surface px-4 py-3 text-sm font-medium shadow-soft transition hover:-translate-y-0.5 hover:border-accent hover:bg-tint disabled:opacity-50">{p}</button>)}
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6" role="log" aria-live="polite" aria-label="Conversation about this material">
            {messages.map((m) => (
              <MessageBubble key={m.id} m={m} isLast={m === lastAssistant} busy={streaming} readState={read.playing === m.id ? "playing" : read.loading === m.id ? "loading" : "idle"}
                onCopy={copy} onRead={(x) => read.toggle(x.id, x.content)} onRegenerate={regenerate} onFeedback={feedback} />
            ))}
          </div>
        )}
      </div>
      <div className="px-3 pb-3 pt-2 sm:px-4">
        <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="mx-auto flex max-w-3xl items-end gap-2 rounded-card border border-line bg-surface p-2 shadow-soft focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
          <textarea ref={box} value={text} onChange={(e) => setText(e.target.value.slice(0, 4000))} rows={1} aria-label="Ask a question about this material" placeholder="Ask about this material…"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }}
            className="max-h-40 min-h-[2.5rem] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm focus:outline-none" />
          {streaming
            ? <button type="button" onClick={() => abort.current?.abort()} aria-label="Stop" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-accent-fg"><Square size={15} fill="currentColor" /></button>
            : <button type="submit" disabled={!text.trim()} aria-label="Send" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-accent-fg transition hover:bg-accent-hover disabled:opacity-40"><ArrowUp size={18} /></button>}
        </form>
        <p className="mt-1.5 text-center text-xs text-muted">Guruji answers from this material and can make mistakes. Check important facts in your book.</p>
      </div>
    </div>
  );
}
