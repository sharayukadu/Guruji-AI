import { useEffect, useRef, useState } from "react";
import { ArrowUp, AudioLines, Loader2, Mic, Square } from "lucide-react";
import { useDictation } from "./useDictation";
import { useToast } from "@/context/ToastContext";
import { cx } from "@/components/ui";
import type { Lang } from "@/lib/types";
import { langName } from "@/lib/text";

const LANG_KEY = "guruji-dictation-lang";

interface Props { value: string; onChange(v: string): void; onSend(): void; onStop(): void; streaming: boolean; defaultLang: Lang; onVoiceMode(): void; autoFocusKey?: string }

export function Composer({ value, onChange, onSend, onStop, streaming, defaultLang, onVoiceMode, autoFocusKey }: Props) {
  const toast = useToast();
  const ta = useRef<HTMLTextAreaElement>(null);
  const [lang, setLang] = useState<Lang>(() => { try { const v = localStorage.getItem(LANG_KEY); if (v === "en" || v === "hi" || v === "mr") return v; } catch { /* ignore */ } return defaultLang; });
  const base = useRef("");
  const dict = useDictation(lang, (t) => onChange((base.current ? base.current + " " : "") + t), (_e, msg) => toast("error", msg));

  useEffect(() => { const el = ta.current; if (!el) return; el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight, 180) + "px"; }, [value]);
  useEffect(() => { ta.current?.focus(); }, [autoFocusKey]);

  const toggleDictation = () => { if (dict.listening) dict.stop(); else { base.current = value.trim(); dict.start(); } };
  const canSend = value.trim().length > 0 && !streaming && !dict.listening;
  const side = "grid h-10 w-10 shrink-0 place-items-center rounded-full transition";

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-3 sm:px-4 sm:pb-4">
      {(dict.listening || dict.transcribing) && (
        <p role="status" className="mb-1.5 px-2 text-xs font-medium text-accent">{dict.transcribing ? "Turning your voice into text…" : `Listening in ${langName[lang]}… tap the mic again when you're done.`}</p>
      )}
      {!dict.listening && !dict.transcribing && value && /* editable-transcript hint only right after dictation */ null}
      <form onSubmit={(e) => { e.preventDefault(); if (canSend) onSend(); }}
        className="flex items-end gap-1.5 rounded-card border border-line bg-surface p-2 shadow-soft focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
        <textarea ref={ta} rows={1} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Ask Guruji anything…" aria-label="Message"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (canSend) onSend(); } }}
          className="max-h-44 min-h-10 flex-1 resize-none bg-transparent px-2.5 py-2.5 text-[0.95rem] placeholder:text-muted/70 focus:outline-none" />
        <select aria-label="Voice typing language" value={lang} onChange={(e) => { const l = e.target.value as Lang; setLang(l); try { localStorage.setItem(LANG_KEY, l); } catch { /* ignore */ } }}
          className="hidden h-10 shrink-0 rounded-full bg-transparent px-1 text-xs font-semibold text-muted hover:bg-tint sm:block">
          {(["en", "hi", "mr"] as Lang[]).map((l) => <option key={l} value={l}>{langName[l]}</option>)}</select>
        <button type="button" onClick={toggleDictation} disabled={dict.transcribing || streaming} aria-pressed={dict.listening} aria-label={dict.listening ? "Stop voice typing" : "Voice typing"} title="Voice typing — speak and edit before sending"
          className={cx(side, dict.listening ? "bg-bad text-white" : "text-muted hover:bg-tint hover:text-ink", "disabled:opacity-40")}>
          {dict.transcribing ? <Loader2 size={19} className="animate-spin" /> : <Mic size={19} className={dict.listening ? "animate-pulse" : ""} />}</button>
        <button type="button" onClick={onVoiceMode} disabled={streaming} aria-label="Start voice conversation" title="Talk with Guruji (voice mode)"
          className={cx(side, "text-accent hover:bg-tint disabled:opacity-40")}><AudioLines size={20} /></button>
        {streaming
          ? <button type="button" onClick={onStop} aria-label="Stop generating" className={cx(side, "bg-ink text-bg")}><Square size={15} fill="currentColor" /></button>
          : <button type="submit" disabled={!canSend} aria-label="Send message" className={cx(side, "bg-accent text-accent-fg hover:bg-accent-hover disabled:opacity-40")}><ArrowUp size={20} /></button>}
      </form>
      <p className="mt-1.5 text-center text-[11px] text-muted">Guruji can make mistakes. Please double-check important facts.</p>
    </div>
  );
}
