import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseSSEBuffer } from "../sse";
import { ageBand } from "../age";
import { detectSpeechLang, greetingName, relativeDay, stripMarkdown } from "../text";
import { pcm16ToFloat32 } from "../voice";
import { api, ApiError, getAccessToken, onAuthLost, setAccessToken } from "../api";
import type { User } from "../types";

const user = (o: Partial<User>): User => ({ id: "1", role: "student", avatar: "student", name: "Asha Patil", nickname: null, email: "a@b.co", phone: null, student: null, teacher: null, ...o });

describe("SSE parser", () => {
  it("parses complete events and keeps the partial tail", () => {
    const r = parseSSEBuffer('event: delta\ndata: {"text":"Hi"}\n\nevent: delta\ndata: {"te');
    expect(r.events).toEqual([{ event: "delta", data: { text: "Hi" } }]);
    expect(r.rest).toBe('event: delta\ndata: {"te');
  });
  it("handles done and error events and ignores malformed data", () => {
    const r = parseSSEBuffer('event: done\ndata: {"message_id":"m1","safety":null}\n\nevent: x\ndata: {bad\n\nevent: error\ndata: {"code":"ai_quota","message":"m"}\n\n');
    expect(r.events.map((e) => e.event)).toEqual(["done", "error"]);
    expect(r.events[0].data.message_id).toBe("m1");
  });
  it("keeps Devanagari intact", () => { expect(parseSSEBuffer('event: delta\ndata: {"text":"नमस्ते"}\n\n').events[0].data.text).toBe("नमस्ते"); });
});

describe("age bands", () => {
  it("maps classes to design bands; teachers and parents are adult", () => {
    const s = (c: number) => ageBand(user({ student: { board: "CBSE", class_level: c, medium: "English", preferred_subjects: [], learning_preferences: null } }));
    expect([1, 5].map(s)).toEqual(["young", "young"]); expect([6, 8].map(s)).toEqual(["mid", "mid"]); expect([9, 12].map(s)).toEqual(["senior", "senior"]);
    expect(ageBand(user({ role: "teacher" }))).toBe("adult"); expect(ageBand(null)).toBe("adult");
  });
});

describe("text helpers", () => {
  it("detects speech language", () => {
    expect(detectSpeechLang("What is gravity?", "hi")).toBe("en");
    expect(detectSpeechLang("गुरुत्वाकर्षण म्हणजे काय", "mr")).toBe("mr");
    expect(detectSpeechLang("गुरुत्वाकर्षण क्या है", "en")).toBe("hi");
    expect(detectSpeechLang("123 !!!", "mr")).toBe("mr");
  });
  it("strips markdown for Read Aloud", () => {
    expect(stripMarkdown("## Title\n**bold** and `code` and [link](http://x.y)\n- item")).toBe("Title\nbold and code and link\nitem");
    expect(stripMarkdown("before ```js\nx=1\n``` after")).toBe("before   after");
  });
  it("greets by nickname or first name", () => {
    expect(greetingName({ nickname: "Ashu", name: "Asha Patil" })).toBe("Ashu"); expect(greetingName({ nickname: null, name: "Asha Patil" })).toBe("Asha");
  });
  it("groups days", () => {
    expect(relativeDay(new Date().toISOString())).toBe("Today");
    expect(relativeDay(new Date(Date.now() - 86400000).toISOString())).toBe("Yesterday");
    expect(relativeDay(new Date(Date.now() - 30 * 86400000).toISOString())).toBe("Older");
  });
});

describe("pcm16ToFloat32", () => {
  it("converts little-endian int16 to [-1,1)", () => {
    const b = new ArrayBuffer(6); const v = new DataView(b); v.setInt16(0, 0, true); v.setInt16(2, 16384, true); v.setInt16(4, -32768, true);
    const f = pcm16ToFloat32(b); expect(Array.from(f)).toEqual([0, 0.5, -1]);
  });
  it("ignores a trailing odd byte", () => { expect(pcm16ToFloat32(new ArrayBuffer(5)).length).toBe(2); });
});

describe("api client: token refresh and session expiry", () => {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const expired = () => json(401, { error: { code: "token_expired", message: "expired" } });
  beforeEach(() => { setAccessToken("old"); });
  afterEach(() => { vi.restoreAllMocks(); onAuthLost(null); setAccessToken(null); });

  it("refreshes once and retries when the access token expired", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      calls.push(`${init.method} ${url} ${(init.headers as any)?.Authorization ?? ""}`);
      if (url.endsWith("/auth/refresh")) return json(200, { access_token: "new", user: {} });
      return (init.headers as any).Authorization === "Bearer new" ? json(200, { ok: 1 }) : expired();
    }));
    expect(await api("/chats")).toEqual({ ok: 1 });
    expect(getAccessToken()).toBe("new");
    expect(calls.filter((c) => c.includes("/auth/refresh")).length).toBe(1);
  });

  it("many parallel 401s trigger a single refresh", async () => {
    let refreshes = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith("/auth/refresh")) { refreshes++; await new Promise((r) => setTimeout(r, 20)); return json(200, { access_token: "new", user: {} }); }
      return (init.headers as any).Authorization === "Bearer new" ? json(200, {}) : expired();
    }));
    await Promise.all([api("/a"), api("/b"), api("/c")]);
    expect(refreshes).toBe(1);
  });

  it("signals session loss when refresh fails", async () => {
    const lost = vi.fn(); onAuthLost(lost);
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.endsWith("/auth/refresh") ? json(401, { error: { code: "session_expired", message: "x" } }) : expired())));
    await expect(api("/chats")).rejects.toMatchObject({ code: "session_expired", status: 401 });
    expect(lost).toHaveBeenCalledOnce(); expect(getAccessToken()).toBeNull();
  });

  it("turns error envelopes into ApiError with friendly messages", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(429, { error: { code: "daily_limit", message: "Daily limit reached." } })));
    const e = await api("/chats").catch((x) => x); expect(e).toBeInstanceOf(ApiError); expect(e).toMatchObject({ status: 429, code: "daily_limit", message: "Daily limit reached." });
  });

  it("reports network failure kindly", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    await expect(api("/chats")).rejects.toMatchObject({ code: "network" });
  });

  it("does not try to refresh wrong-password logins", async () => {
    const f = vi.fn(async () => json(401, { error: { code: "invalid_credentials", message: "Wrong email or password." } })); vi.stubGlobal("fetch", f);
    await expect(api("/auth/login", { method: "POST", body: {}, auth: false })).rejects.toMatchObject({ code: "invalid_credentials" });
    expect(f).toHaveBeenCalledTimes(1);
  });
});
