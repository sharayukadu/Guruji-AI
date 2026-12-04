import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { Lang } from "@/lib/types";
import { speechLocale } from "@/lib/text";

type Rec = any;
const SR: any = typeof window !== "undefined" ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : undefined;

export type DictationError = "denied" | "unsupported" | "failed" | "no-device";

/**
 * Simple voice typing (NOT the continuous voice conversation).
 * Uses the browser's speech recognition when present (live words appear as you speak);
 * otherwise records a short clip and sends it to the backend /voice/transcribe.
 * Either way the text lands in the (editable) message box - nothing is sent automatically.
 */
export function useDictation(lang: Lang, onText: (text: string) => void, onError: (e: DictationError, msg: string) => void) {
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recRef = useRef<Rec>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const textRef = useRef("");
  const cb = useRef({ onText, onError }); cb.current = { onText, onError };

  const stop = useCallback(() => {
    recRef.current?.stop?.();
    if (mediaRef.current && mediaRef.current.state !== "inactive") mediaRef.current.stop();
  }, []);
  useEffect(() => () => { recRef.current?.abort?.(); if (mediaRef.current?.state === "recording") mediaRef.current.stop(); }, []);

  const startRecorder = useCallback(async () => {
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) {
      const n = (e as DOMException).name;
      cb.current.onError(n === "NotFoundError" ? "no-device" : "denied", n === "NotFoundError" ? "No microphone was found." : "Microphone access is blocked. Allow it in your browser's address bar.");
      return;
    }
    const chunks: Blob[] = [];
    const mr = new MediaRecorder(stream); mediaRef.current = mr;
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop()); setListening(false);
      if (!chunks.length) return;
      setTranscribing(true);
      try {
        const type = mr.mimeType || "audio/webm"; const fd = new FormData();
        fd.append("file", new Blob(chunks, { type }), "voice.webm"); fd.append("language", lang);
        const r = await api<{ text: string }>("/voice/transcribe", { method: "POST", form: fd });
        if (r.text) cb.current.onText(r.text);
      } catch (e) { cb.current.onError("failed", (e as Error).message || "Voice typing didn't work. Please try again."); }
      finally { setTranscribing(false); }
    };
    mr.start(); setListening(true);
    window.setTimeout(() => mr.state === "recording" && mr.stop(), 60000);
  }, [lang]);

  const start = useCallback(async () => {
    if (listening) return;
    if (SR) {
      const rec: Rec = new SR(); recRef.current = rec; textRef.current = "";
      rec.lang = speechLocale[lang]; rec.interimResults = true; rec.continuous = true;
      rec.onresult = (e: any) => {
        let t = ""; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
        textRef.current = t; cb.current.onText(t);
      };
      rec.onerror = (e: any) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") cb.current.onError("denied", "Microphone access is blocked. Allow it in your browser's address bar.");
        else if (e.error === "language-not-supported") cb.current.onError("unsupported", "This browser can't listen in that language. Try typing, or use Chrome.");
        else if (e.error === "audio-capture") cb.current.onError("no-device", "No microphone was found.");
        else if (e.error !== "no-speech" && e.error !== "aborted") cb.current.onError("failed", "Voice typing stopped. Please try again.");
      };
      rec.onend = () => setListening(false);
      try { rec.start(); setListening(true); } catch { cb.current.onError("failed", "Voice typing couldn't start."); }
    } else if (typeof MediaRecorder !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function") {
      await startRecorder();
    } else cb.current.onError("unsupported", "Voice typing isn't supported in this browser.");
  }, [lang, listening, startRecorder]);

  return { listening, transcribing, start, stop, usesBrowserRecognition: !!SR };
}
