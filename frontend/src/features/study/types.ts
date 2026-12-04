export type SourceType = "text" | "pdf" | "both";
export interface MaterialSummary {
  id: string; board: string; class_level: number; subject: string; chapter: string; source_type: SourceType;
  pdf_filename: string | null; pdf_page_count: number | null; char_count: number; chunk_count: number; preview: string;
  created_at: string; updated_at: string;
}
export interface MaterialDetailData extends MaterialSummary { text: string | null; pdf_pages: string[] }
export interface MaterialListData { items: MaterialSummary[]; total: number }

// Mirrors the backend defaults (STUDY_MAX_PDF_MB / STUDY_MIN_CHARS / STUDY_MAX_CHARS); the server is the source of truth.
export const MAX_PDF_MB = 10;
export const MIN_CHARS = 30;
export const MAX_CHARS = 400_000;

export const SOURCE_LABEL: Record<SourceType, string> = { text: "Pasted text", pdf: "PDF", both: "Text + PDF" };
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
export const fmtSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
