import type { Lang } from "./types";

/** Which language to speak a piece of text in (for Read Aloud): Devanagari => Hindi/Marathi, else English. */
export function detectSpeechLang(text: string, preferred: Lang): Lang {
  const letters = text.replace(/[\s\d\p{P}\p{S}]/gu, "");
  if (!letters) return preferred;
  const deva = (letters.match(/[ऀ-ॿ]/g) ?? []).length;
  if (deva / letters.length > 0.3) return preferred === "mr" ? "mr" : "hi";
  return "en";
}

/** Strip Markdown so Read Aloud doesn't say "asterisk asterisk". */
export function stripMarkdown(md: string): string {
  return md.replace(/```[\s\S]*?```/g, " ").replace(/`([^`]*)`/g, "$1").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s*/gm, "").replace(/(\*\*|__|\*|_)/g, "").replace(/^\s*[-*+]\s+/gm, "").replace(/^\s*>\s?/gm, "")
    .replace(/\n{2,}/g, "\n").trim();
}

export const speechLocale: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };
export const langName: Record<Lang, string> = { en: "English", hi: "हिन्दी", mr: "मराठी" };

export function greetingName(u: { nickname: string | null; name: string }) { return u.nickname || u.name.split(" ")[0]; }
export function relativeDay(iso: string): string {
  const d = new Date(iso); const now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "Previous 7 days" : "Older";
}
