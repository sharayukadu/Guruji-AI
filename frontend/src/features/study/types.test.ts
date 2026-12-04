import { describe, expect, it } from "vitest";
import { fmtDate, fmtSize, MAX_PDF_MB, MIN_CHARS, SOURCE_LABEL } from "./types";

describe("study helpers", () => {
  it("formats file sizes", () => { expect(fmtSize(10)).toBe("1 KB"); expect(fmtSize(2048)).toBe("2 KB"); expect(fmtSize(3.5 * 1024 * 1024)).toBe("3.5 MB"); });
  it("has labels for every source type", () => { expect(Object.keys(SOURCE_LABEL).sort()).toEqual(["both", "pdf", "text"]); });
  it("formats dates and exposes the limits the server enforces", () => { expect(fmtDate("2026-12-04T10:00:00Z")).toMatch(/2026/); expect(MAX_PDF_MB).toBe(10); expect(MIN_CHARS).toBe(30); });
});
