import { useCallback, useEffect, useRef, useState } from "react";
import { apiBlob, ApiError } from "@/lib/api";
import { detectSpeechLang, stripMarkdown } from "@/lib/text";
import type { Lang } from "@/lib/types";
import { useToast } from "@/context/ToastContext";

/** Read Aloud for normal text replies (backend TTS; one message plays at a time). */
export function useReadAloud(preferred: Lang, speed: number) {
  const toast = useToast();
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  const seq = useRef(0);

  const stop = useCallback(() => {
    seq.current++; audio.current?.pause(); audio.current = null;
    if (url.current) { URL.revokeObjectURL(url.current); url.current = null; }
    setPlaying(null); setLoading(null);
  }, []);
  useEffect(() => stop, [stop]);

  const toggle = useCallback(async (id: string, markdown: string) => {
    if (playing === id || loading === id) { stop(); return; }
    stop(); const my = ++seq.current; setLoading(id);
    try {
      const text = stripMarkdown(markdown).slice(0, 3000);
      const lang = detectSpeechLang(text, preferred);
      const blob = await apiBlob("/voice/tts", { method: "POST", body: { text, language: lang } });
      if (seq.current !== my) return;
      const u = URL.createObjectURL(blob); url.current = u;
      const a = new Audio(u); a.playbackRate = speed; (a as any).preservesPitch = true; audio.current = a;
      a.onended = () => stop();
      await a.play(); if (seq.current !== my) return;
      setLoading(null); setPlaying(id);
    } catch (e) {
      if (seq.current === my) { stop(); toast("error", e instanceof ApiError ? e.message : "Couldn't play that. Please try again."); }
    }
  }, [playing, loading, preferred, speed, stop, toast]);

  return { playing, loading, toggle, stop };
}
