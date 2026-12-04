import type { User } from "./types";
export type AgeBand = "young" | "mid" | "senior" | "adult";
/** Student Classes 1-5 playful, 6-8 balanced, 9-12 mature. Teacher & Parent: professional-friendly ("adult"). */
export function ageBand(user: User | null | undefined): AgeBand {
  const c = user?.student?.class_level;
  if (!c) return "adult";
  return c <= 5 ? "young" : c <= 8 ? "mid" : "senior";
}
