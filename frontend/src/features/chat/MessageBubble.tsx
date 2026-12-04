import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Copy, LoaderCircle, Mic, RefreshCw, ThumbsDown, ThumbsUp, Volume2, VolumeX, CircleAlert } from "lucide-react";
import logoMark from "@/assets/logo-mark.svg";
import { cx } from "@/components/ui";

export interface UiMessage { id: string; role: "user" | "assistant"; content: string; feedback: number; streaming?: boolean; error?: string; retryId?: string; voice?: boolean; stopped?: boolean }

interface Actions { onCopy(m: UiMessage): void; onRead(m: UiMessage): void; onRegenerate(m: UiMessage): void; onFeedback(m: UiMessage, v: -1 | 1): void }
interface Props extends Actions { m: UiMessage; isLast: boolean; readState: "idle" | "loading" | "playing"; busy: boolean }

const Dots = () => <span className="inline-flex gap-1 py-1" aria-label="Guruji is thinking" role="status">{[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 rounded-full bg-accent" style={{ animation: `dots 1.1s ${i * 0.16}s infinite` }} />)}</span>;

export const MessageBubble = memo(function MessageBubble({ m, isLast, readState, busy, onCopy, onRead, onRegenerate, onFeedback }: Props) {
  if (m.role === "user") {
    return (
      <div className="flex justify-end" data-testid="msg-user">
        <div className="max-w-[88%] whitespace-pre-wrap break-words rounded-card rounded-br-md bg-tint px-4 py-2.5 text-[0.95rem] leading-relaxed sm:max-w-[78%]">
          {m.voice && <Mic size={13} className="mr-1.5 inline -translate-y-px text-accent" aria-label="Spoken" />}{m.content}
        </div>
      </div>
    );
  }
  const showActions = !m.streaming && !m.error && m.content;
  const btn = "grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-tint hover:text-ink disabled:opacity-40";
  return (
    <div className="group flex gap-3" data-testid="msg-assistant">
      <img src={logoMark} alt="" width={30} height={30} className="mt-0.5 h-[30px] w-[30px] shrink-0 rounded-[28%]" />
      <div className="min-w-0 flex-1">
        {m.streaming && !m.content ? <Dots /> : m.error ? (
          <div role="alert" className="flex items-start gap-2 rounded-ctl bg-bad-soft px-3.5 py-2.5 text-sm text-bad"><CircleAlert size={17} className="mt-0.5 shrink-0" />
            <div><p>{m.error}</p>{m.retryId && <button onClick={() => onRegenerate(m)} disabled={busy} className="mt-1 font-semibold underline">Try again</button>}</div></div>
        ) : (
          <div className="prose-chat text-[0.95rem]"><ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>{m.streaming && <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-accent" aria-hidden />}</div>
        )}
        {m.stopped && <p className="mt-1 text-xs text-muted">Stopped. <button className="font-semibold text-accent underline" onClick={() => onRegenerate(m)} disabled={busy}>Get a full answer</button></p>}
        {showActions && (
          <div className={cx("mt-1 flex items-center gap-0.5 transition", isLast ? "opacity-100" : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100")} role="toolbar" aria-label="Message actions">
            <button className={btn} aria-label="Copy" title="Copy" onClick={() => onCopy(m)}><Copy size={16} /></button>
            <button className={btn} aria-label={readState === "playing" ? "Stop reading" : "Read aloud"} title="Read aloud" onClick={() => onRead(m)}>
              {readState === "loading" ? <LoaderCircle size={16} className="animate-spin" /> : readState === "playing" ? <VolumeX size={16} className="text-accent" /> : <Volume2 size={16} />}</button>
            <button className={cx(btn, m.feedback === 1 && "!text-ok")} aria-label="Good answer" aria-pressed={m.feedback === 1} title="Good answer" onClick={() => onFeedback(m, 1)}><ThumbsUp size={16} fill={m.feedback === 1 ? "currentColor" : "none"} /></button>
            <button className={cx(btn, m.feedback === -1 && "!text-bad")} aria-label="Bad answer" aria-pressed={m.feedback === -1} title="Bad answer" onClick={() => onFeedback(m, -1)}><ThumbsDown size={16} fill={m.feedback === -1 ? "currentColor" : "none"} /></button>
            {isLast && <button className={btn} aria-label="Regenerate" title="Regenerate" disabled={busy} onClick={() => onRegenerate(m)}><RefreshCw size={16} /></button>}
          </div>
        )}
      </div>
    </div>
  );
});
