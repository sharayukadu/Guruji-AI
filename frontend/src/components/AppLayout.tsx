import { Suspense, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Menu, Plus } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { Logo, PageLoader } from "./ui";

export function AppLayout() {
  const [open, setOpen] = useState(false);
  const loc = useLocation(); const nav = useNavigate();
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role=menu]") && setOpen(false); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [open]);
  return (
    <div className="flex h-dvh overflow-hidden bg-bg">
      <aside className="hidden w-72 shrink-0 border-r border-line md:block" aria-label="Sidebar"><Sidebar /></aside>
      {/* mobile drawer */}
      <div className={`fixed inset-0 z-50 md:hidden ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
        <div className={`absolute inset-0 bg-[#1b1236]/45 transition-opacity ${open ? "opacity-100" : "opacity-0"}`} onClick={() => setOpen(false)} />
        <div className={`absolute inset-y-0 left-0 w-[85%] max-w-80 border-r border-line shadow-soft transition-transform ${open ? "translate-x-0" : "-translate-x-full"}`}>{open && <Sidebar onNavigate={() => setOpen(false)} />}</div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-bg px-3 md:hidden">
          <button aria-label="Open menu" onClick={() => setOpen(true)} className="grid h-10 w-10 place-items-center rounded-full hover:bg-tint"><Menu size={22} /></button>
          <Logo size={28} />
          <button aria-label="New chat" onClick={() => nav("/chat", { state: { fresh: Date.now() } })} className="grid h-10 w-10 place-items-center rounded-full text-accent hover:bg-tint"><Plus size={22} /></button>
        </header>
        <main className="relative min-h-0 flex-1"><Suspense fallback={<PageLoader />}><Outlet /></Suspense></main>
      </div>
    </div>
  );
}
