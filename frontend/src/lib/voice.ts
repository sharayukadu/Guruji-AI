import { API, getAccessToken } from "./api";
import type { TicketResponse, VoiceState } from "./types";

export type MicProblem = "denied" | "no-device" | "unsupported" | "other";
export class MicError extends Error { constructor(public kind: MicProblem, message: string) { super(message); } }

/** Ask for the microphone with settings that help conversation (echo cancel, noise suppression). */
export async function requestMic(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined")
    throw new MicError("unsupported", "This browser can't do live voice. Try a recent Chrome, Edge, Safari or Firefox.");
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  } catch (e) {
    const n = (e as DOMException).name;
    if (n === "NotAllowedError" || n === "SecurityError") throw new MicError("denied", "Microphone access is blocked.");
    if (n === "NotFoundError" || n === "OverconstrainedError") throw new MicError("no-device", "No microphone was found.");
    throw new MicError("other", "The microphone couldn't be started.");
  }
}

export interface VoiceEvents {
  onState(s: VoiceState): void;
  onTranscript(role: "user" | "assistant", text: string): void;
  onInterrupted(): void;
  onConversation(id: string): void;
  onSupport(message: string): void;
  onLimit(message: string): void;
  onError(code: string, message: string): void;
  onEnded(info: { seconds: number; conversationId: string | null }): void;
  onLevel(input: number, output: number): void;
}

export function wsUrl(path: string, ticket: string): string {
  const base = (import.meta.env.VITE_API_BASE ?? "").replace(/\/$/, "") || window.location.origin;
  const u = new URL(base);
  const apiPath = path.startsWith("/api/") ? path : `${API}${path}`;
  return `${u.protocol === "https:" ? "wss" : "ws"}://${u.host}${apiPath}?ticket=${encodeURIComponent(ticket)}`;
}

/** int16 PCM bytes -> float32 samples. Exported for unit tests. */
export function pcm16ToFloat32(buf: ArrayBuffer): Float32Array {
  const n = Math.floor(buf.byteLength / 2);
  const view = new DataView(buf);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = view.getInt16(i * 2, true) / 0x8000;
  return out;
}

export class VoiceClient {
  private ws: WebSocket | null = null;
  private micCtx: AudioContext | null = null;
  private outCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private sources = new Set<AudioBufferSourceNode>();
  private nextTime = 0;
  private inLevel = 0;
  private timer: number | null = null;
  private finished = false;
  private paused = false;

  constructor(private ev: VoiceEvents) {}

  async start(ticket: TicketResponse, stream: MediaStream): Promise<void> {
    this.stream = stream;
    this.ev.onState("connecting");
    // playback context (24 kHz = what the server sends)
    this.outCtx = new AudioContext({ sampleRate: 24000 });
    this.analyser = this.outCtx.createAnalyser(); this.analyser.fftSize = 512;
    this.analyser.connect(this.outCtx.destination);
    // mic capture at the device rate; the worklet downsamples to 16 kHz
    this.micCtx = new AudioContext();
    await this.micCtx.audioWorklet.addModule("/pcm-worklet.js");
    const src = this.micCtx.createMediaStreamSource(stream);
    const node = new AudioWorkletNode(this.micCtx, "pcm-capture");
    src.connect(node);
    const ws = new WebSocket(wsUrl(ticket.ws_path, ticket.ticket));
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    node.port.onmessage = (m) => {
      this.inLevel = m.data.level;
      if (!this.paused && ws.readyState === WebSocket.OPEN) ws.send(m.data.pcm as ArrayBuffer);
    };
    ws.onmessage = (m) => (typeof m.data === "string" ? this.onJson(JSON.parse(m.data)) : this.play(m.data as ArrayBuffer));
    ws.onclose = (e) => {
      if (this.finished) return;
      this.finish();
      if (e.code === 4401) this.ev.onError("ticket", "The voice session couldn't start. Please try again.");
      else if (e.code === 4403) this.ev.onError("origin", "This site isn't allowed to start voice. Please contact support.");
      else this.ev.onError("connection", "The voice connection was lost.");
    };
    ws.onerror = () => { /* onclose follows */ };
    this.timer = window.setInterval(() => this.ev.onLevel(this.inLevel, this.outLevel()), 70);
    await this.micCtx.resume(); await this.outCtx.resume();
  }

  private outLevel(): number {
    if (!this.analyser || this.sources.size === 0) return 0;
    const a = new Uint8Array(this.analyser.fftSize); this.analyser.getByteTimeDomainData(a);
    let s = 0; for (const v of a) { const x = (v - 128) / 128; s += x * x; }
    return Math.sqrt(s / a.length);
  }

  private onJson(m: any) {
    switch (m.type) {
      case "state": this.ev.onState(m.state as VoiceState); break;
      case "transcript": this.ev.onTranscript(m.role, m.text); break;
      case "interrupted": this.flush(); this.ev.onInterrupted(); break;   // barge-in: silence Guruji immediately
      case "conversation": this.ev.onConversation(m.id); break;
      case "support": this.ev.onSupport(m.message); break;
      case "limit": this.ev.onLimit(m.message); break;
      case "error": this.ev.onError(m.code, m.message); break;
      case "ended": this.finished = true; this.ev.onEnded({ seconds: m.seconds, conversationId: m.conversation_id }); this.cleanup(); break;
    }
  }

  private play(buf: ArrayBuffer) {
    const ctx = this.outCtx; if (!ctx || !this.analyser) return;
    const f32 = pcm16ToFloat32(buf); if (!f32.length) return;
    const ab = ctx.createBuffer(1, f32.length, 24000); ab.copyToChannel(f32 as Float32Array<ArrayBuffer>, 0);
    const s = ctx.createBufferSource(); s.buffer = ab; s.connect(this.analyser);
    const t = Math.max(ctx.currentTime + 0.03, this.nextTime);
    s.start(t); this.nextTime = t + ab.duration;
    this.sources.add(s); s.onended = () => this.sources.delete(s);
  }

  /** Stop everything Guruji is saying right now. */
  flush() { this.sources.forEach((s) => { try { s.stop(); } catch { /* already stopped */ } }); this.sources.clear(); this.nextTime = 0; }

  private send(o: object) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(o)); }
  pause() { this.paused = true; this.stream?.getAudioTracks().forEach((t) => (t.enabled = false)); this.send({ type: "pause" }); }
  resume() { this.paused = false; this.stream?.getAudioTracks().forEach((t) => (t.enabled = true)); this.send({ type: "resume" }); }

  /** Ask the server to finish (it saves the conversation), then tidy up. */
  end(): Promise<void> {
    return new Promise((resolve) => {
      if (this.finished || !this.ws || this.ws.readyState !== WebSocket.OPEN) { this.finish(); return resolve(); }
      this.send({ type: "end" });
      const t = window.setTimeout(() => { this.finish(); resolve(); }, 2500);
      const prev = this.ws.onclose; this.ws.onclose = (e) => { window.clearTimeout(t); prev?.call(this.ws!, e); this.finish(); resolve(); };
    });
  }

  private finish() { this.finished = true; this.cleanup(); }
  private cleanup() {
    this.flush();
    if (this.timer) { window.clearInterval(this.timer); this.timer = null; }
    this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null;
    this.micCtx?.close().catch(() => {}); this.micCtx = null;
    this.outCtx?.close().catch(() => {}); this.outCtx = null;
    try { this.ws?.close(); } catch { /* ignore */ }
  }
}

export { getAccessToken };
