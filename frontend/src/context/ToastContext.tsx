import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";

type Kind = "success" | "error" | "info";
interface T { id: number; kind: Kind; text: string }
const Ctx = createContext<(kind: Kind, text: string) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<T[]>([]);
  const n = useRef(0);
  const push = useCallback((kind: Kind, text: string) => {
    const id = ++n.current;
    setItems((a) => [...a.slice(-2), { id, kind, text }]);
    window.setTimeout(() => setItems((a) => a.filter((x) => x.id !== id)), kind === "error" ? 6500 : 3500);
  }, []);
  const value = useMemo(() => push, [push]);
  const icon = { success: <CircleCheck size={18} className="text-ok" />, error: <CircleAlert size={18} className="text-bad" />, info: <Info size={18} className="text-accent" /> };
  return (
    <Ctx.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4">
        {items.map((t) => (
          <div key={t.id} role={t.kind === "error" ? "alert" : "status"} className="pop-in pointer-events-auto flex max-w-md items-start gap-2.5 rounded-ctl border border-line bg-surface px-4 py-3 text-sm shadow-soft">
            <span className="mt-0.5">{icon[t.kind]}</span><span className="flex-1">{t.text}</span>
            <button aria-label="Dismiss" className="text-muted hover:text-ink" onClick={() => setItems((a) => a.filter((x) => x.id !== t.id))}><X size={16} /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
