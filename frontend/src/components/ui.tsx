import { forwardRef, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";
import logoMark from "@/assets/logo-mark.svg";
import { avatarSrc, roleLabel } from "./illustrations";
import type { Role } from "@/lib/types";

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

/* ---------- Button ---------- */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md" | "lg"; loading?: boolean };
export const Button = forwardRef<HTMLButtonElement, BtnProps>(({ variant = "primary", size = "md", loading, className, children, disabled, ...p }, ref) => (
  <button ref={ref} disabled={disabled || loading} {...p}
    className={cx("inline-flex items-center justify-center gap-2 rounded-ctl font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55",
      size === "sm" && "px-3 py-1.5 text-sm", size === "md" && "px-4 py-2.5 text-sm", size === "lg" && "px-5 py-3 text-base",
      variant === "primary" && "bg-accent text-accent-fg hover:bg-accent-hover shadow-soft",
      variant === "secondary" && "border border-line bg-surface text-ink hover:bg-tint",
      variant === "ghost" && "text-muted hover:bg-tint hover:text-ink",
      variant === "danger" && "bg-bad text-white hover:opacity-90", className)}>
    {loading && <Loader2 size={16} className="animate-spin" />}{children}
  </button>
));

/* ---------- Form fields ---------- */
export function Field({ label, hint, error, children, htmlFor, optional }: { label: string; hint?: string; error?: string; children: ReactNode; htmlFor?: string; optional?: boolean }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="flex items-baseline justify-between text-sm font-semibold">
        <span>{label}</span>{optional && <span className="text-xs font-normal text-muted">Optional</span>}
      </label>
      {children}
      {error ? <p role="alert" className="text-xs text-bad">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
const fieldCls = "w-full rounded-ctl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:opacity-60";
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} {...p} className={cx(fieldCls, className)} />);
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => <textarea ref={ref} {...p} className={cx(fieldCls, className)} />);
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => <select ref={ref} {...p} className={cx(fieldCls, "appearance-none bg-[length:1rem] bg-[right_0.9rem_center] bg-no-repeat pr-9", className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%238a85b0' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} />);

export function Segmented<T extends string | number>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cx("inline-flex w-full rounded-ctl bg-tint p-1", className)}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}
          className={cx("flex-1 rounded-[calc(var(--r-ctl)-4px)] px-3 py-2 text-sm font-semibold transition", o.value === value ? "bg-surface text-accent shadow-soft" : "text-muted hover:text-ink")}>{o.label}</button>
      ))}
    </div>
  );
}

export const Spinner = ({ size = 20 }: { size?: number }) => <Loader2 size={size} className="animate-spin text-accent" aria-label="Loading" />;
export const PageLoader = () => <div className="grid h-full place-items-center"><Spinner size={28} /></div>;

/* ---------- Brand ---------- */
export function Logo({ size = 36, tagline = false, className }: { size?: number; tagline?: boolean; className?: string }) {
  return (
    <div className={cx("flex items-center gap-3", className)}>
      <img src={logoMark} alt="" width={size} height={size} className="rounded-[28%]" />
      <div className="leading-none">
        <div className="font-display text-[1.45rem] font-extrabold tracking-tight text-ink" style={{ fontSize: size * 0.62 }}>Guruji AI</div>
        {tagline && <div className="mt-1 text-xs font-medium text-muted">Learn. Ask. Understand.</div>}
      </div>
    </div>
  );
}

export function Avatar({ role, size = 40, className }: { role: Role; size?: number; className?: string }) {
  return <img src={avatarSrc[role]} alt={`${roleLabel[role]} avatar`} width={size} height={size} style={{ width: size, height: size }} className={cx("shrink-0 rounded-full object-cover ring-2 ring-tint2", className)} />;
}

/* ---------- Modal / confirm ---------- */
export function Modal({ open, onClose, title, children, wide, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  const id = useId(); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("input,textarea,select,button[data-autofocus]")?.focus();
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] grid place-items-center p-4">
      <div className="absolute inset-0 bg-[#1b1236]/45 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} className={cx("pop-in relative flex max-h-[92dvh] w-full flex-col rounded-card border border-line bg-surface shadow-soft", wide ? "max-w-xl" : "max-w-md")}>
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-5"><h2 id={id} className="text-lg font-bold">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="rounded-full p-1.5 text-muted hover:bg-tint hover:text-ink"><X size={18} /></button></div>
        <div className="overflow-y-auto px-5 pb-5 pt-2">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</div>}
      </div>
    </div>, document.body);
}

export function ConfirmDialog({ open, title, message, confirmLabel = "Delete", danger = true, loading, onConfirm, onClose }: { open: boolean; title: string; message: ReactNode; confirmLabel?: string; danger?: boolean; loading?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm} data-autofocus>{confirmLabel}</Button></>}>
      <div className="text-sm text-muted">{message}</div>
    </Modal>
  );
}

/* ---------- Floating menu (three-dot popup): overlays the page, anchored to its trigger, never shifts layout ---------- */
export function FloatingMenu({ anchor, open, onClose, children, label = "Chat options" }: { anchor: HTMLElement | null; open: boolean; onClose: () => void; children: ReactNode; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    if (!open || !anchor || !ref.current) return;
    const a = anchor.getBoundingClientRect(); const m = ref.current.getBoundingClientRect();
    const margin = 8;
    let left = Math.min(Math.max(margin, a.right - m.width), window.innerWidth - m.width - margin);
    let top = a.bottom + 6;
    if (top + m.height > window.innerHeight - margin) top = Math.max(margin, a.top - m.height - 6);   // flip upward near the bottom
    setPos({ top, left });
  }, [open, anchor, children]);
  useEffect(() => {
    if (!open) { setPos(null); return; }
    const down = (e: PointerEvent) => { const t = e.target as Node; if (!ref.current?.contains(t) && !anchor?.contains(t)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { onClose(); anchor?.focus(); } };
    document.addEventListener("pointerdown", down); document.addEventListener("keydown", key);
    window.addEventListener("resize", onClose); window.addEventListener("scroll", onClose, true);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key); window.removeEventListener("resize", onClose); window.removeEventListener("scroll", onClose, true); };
  }, [open, anchor, onClose]);
  if (!open) return null;
  return createPortal(
    <div ref={ref} role="menu" aria-label={label} style={{ position: "fixed", top: pos?.top ?? -9999, left: pos?.left ?? -9999, visibility: pos ? "visible" : "hidden" }}
      className="pop-in z-[90] min-w-40 overflow-hidden rounded-ctl border border-line bg-surface p-1 shadow-soft">{children}</div>, document.body);
}
export function MenuItem({ icon, children, danger, onClick }: { icon: ReactNode; children: ReactNode; danger?: boolean; onClick: () => void }) {
  return <button role="menuitem" onClick={onClick} className={cx("flex w-full items-center gap-2.5 rounded-[calc(var(--r-ctl)-4px)] px-3 py-2 text-left text-sm font-medium hover:bg-tint", danger && "text-bad")}>{icon}{children}</button>;
}

/** decorative role illustration on the right; subtle, faded, never a background image */
export function Decor({ src, className, width = 420 }: { src: string; className?: string; width?: number }) {
  return <img src={src} alt="" aria-hidden="true" draggable={false} style={{ width, opacity: "var(--illus-opacity)" }} className={cx("illus-fade pointer-events-none absolute bottom-0 right-0 hidden select-none lg:block", className)} />;
}
