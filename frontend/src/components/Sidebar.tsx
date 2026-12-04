import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { BookOpen, ClipboardCheck, EllipsisVertical, MessageSquare, Moon, Pencil, Plus, Search, Settings as Gear, Sun, Trash2, UserRound, X } from "lucide-react";
import { api } from "@/lib/api";
import { relativeDay } from "@/lib/text";
import type { Conversation, ConversationList } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { Avatar, Button, ConfirmDialog, cx, FloatingMenu, Input, Logo, MenuItem, Modal, Spinner } from "./ui";
import { roleLabel } from "./illustrations";

const navCls = ({ isActive }: { isActive: boolean }) => cx("flex items-center gap-3 rounded-ctl px-3 py-2.5 text-sm font-semibold transition", isActive ? "bg-tint text-accent" : "text-ink/80 hover:bg-tint/70");

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user, theme, toggleTheme } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const qc = useQueryClient();
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState(""); const [dq, setDq] = useState("");
  useEffect(() => { const t = setTimeout(() => setDq(q.trim()), 250); return () => clearTimeout(t); }, [q]);

  const chats = useInfiniteQuery({
    queryKey: ["chats", dq],
    queryFn: ({ pageParam }) => api<ConversationList>("/chats", { query: { q: dq, limit: 30, before: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l) => l.next_cursor ?? undefined,
  });
  const items = useMemo(() => chats.data?.pages.flatMap((p) => p.items) ?? [], [chats.data]);
  const groups = useMemo(() => { const g: Record<string, Conversation[]> = {}; items.forEach((c) => (g[relativeDay(c.last_message_at)] ??= []).push(c)); return Object.entries(g); }, [items]);

  // floating menu / dialogs
  const [menu, setMenu] = useState<{ chat: Conversation; anchor: HTMLElement } | null>(null);
  const [renaming, setRenaming] = useState<Conversation | null>(null);
  const [deleting, setDeleting] = useState<Conversation | null>(null);
  const [title, setTitle] = useState("");
  const activeId = loc.pathname.startsWith("/chat/") ? loc.pathname.split("/")[2] : null;

  const rename = useMutation({
    mutationFn: (v: { id: string; title: string }) => api<Conversation>(`/chats/${v.id}`, { method: "PATCH", body: { title: v.title } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["chats"] }); setRenaming(null); toast("success", "Chat renamed"); },
    onError: (e: Error) => toast("error", e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/chats/${id}`, { method: "DELETE" }),
    onSuccess: (_d, id) => { qc.invalidateQueries({ queryKey: ["chats"] }); qc.removeQueries({ queryKey: ["chat", id] }); setDeleting(null); toast("success", "Chat deleted"); if (id === activeId) nav("/chat"); },
    onError: (e: Error) => toast("error", e.message),
  });

  const go = () => onNavigate?.();
  const newChat = () => { nav("/chat", { state: { fresh: Date.now() } }); go(); };
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (searching) searchRef.current?.focus(); }, [searching]);

  return (
    <div className="flex h-full w-full flex-col bg-soft">
      <div className="flex items-center justify-between px-4 pb-2 pt-4"><NavLink to="/chat" onClick={go} aria-label="Guruji AI home"><Logo tagline size={40} /></NavLink></div>
      <div className="px-3 pb-2 pt-2">
        <Button className="w-full justify-start" size="lg" onClick={newChat}><Plus size={18} />New Chat</Button>
      </div>
      <nav className="space-y-0.5 px-3" aria-label="Main">
        <NavLink to="/chat" end={false} onClick={go} className={({ isActive }) => navCls({ isActive: isActive && !loc.pathname.startsWith("/chat/") ? true : isActive })}><MessageSquare size={18} />Home / AI Chat</NavLink>
        <NavLink to="/practice-quiz" onClick={go} className={navCls}><ClipboardCheck size={18} />Practice &amp; Quiz</NavLink>
        <NavLink to="/study-material" onClick={go} className={navCls}><BookOpen size={18} />My Study Material</NavLink>
      </nav>

      <div className="mt-3 flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between px-5 pb-1.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted">Recents</h2>
          <button aria-label={searching ? "Close search" : "Search chats"} onClick={() => { setSearching((s) => !s); setQ(""); }} className="rounded-full p-1.5 text-muted hover:bg-tint hover:text-ink">{searching ? <X size={15} /> : <Search size={15} />}</button>
        </div>
        {searching && <div className="px-3 pb-2"><Input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats…" aria-label="Search chats" className="py-2" /></div>}
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" data-testid="recents">
          {chats.isLoading && <div className="grid place-items-center py-6"><Spinner /></div>}
          {chats.isError && <p className="px-3 py-3 text-sm text-bad">Couldn't load your chats. <button className="underline" onClick={() => chats.refetch()}>Retry</button></p>}
          {!chats.isLoading && !chats.isError && items.length === 0 && <p className="px-3 py-4 text-sm text-muted">{dq ? "No chats match your search." : "Your conversations will appear here."}</p>}
          {groups.map(([day, list]) => (
            <div key={day} className="mb-2">
              <div className="px-3 pb-1 pt-2 text-[11px] font-semibold text-muted/80">{day}</div>
              {list.map((c) => (
                <div key={c.id} className={cx("group relative flex items-center rounded-ctl", activeId === c.id ? "bg-tint" : "hover:bg-tint/60")}>
                  <NavLink to={`/chat/${c.id}`} onClick={go} title={c.title} className="min-w-0 flex-1 truncate py-2 pl-3 pr-1 text-sm font-medium">{c.title}</NavLink>
                  {/* fixed-size trigger: showing it never moves other items */}
                  <button aria-label={`Options for ${c.title}`} aria-haspopup="menu" aria-expanded={menu?.chat.id === c.id}
                    onClick={(e) => setMenu(menu?.chat.id === c.id ? null : { chat: c, anchor: e.currentTarget })}
                    className={cx("mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-tint2 hover:text-ink focus:opacity-100 max-md:opacity-100 md:opacity-0 md:group-hover:opacity-100", menu?.chat.id === c.id && "md:opacity-100")}>
                    <EllipsisVertical size={16} /></button>
                </div>
              ))}
            </div>
          ))}
          {chats.hasNextPage && <Button variant="ghost" size="sm" className="mx-2 w-[calc(100%-1rem)]" loading={chats.isFetchingNextPage} onClick={() => chats.fetchNextPage()}>Show older chats</Button>}
        </div>
      </div>

      <div className="space-y-1 border-t border-line p-3">
        <NavLink to="/profile" onClick={go} className={({ isActive }) => cx("flex items-center gap-3 rounded-ctl px-2 py-2", isActive ? "bg-tint" : "hover:bg-tint/70")} aria-label="Profile">
          {user && <Avatar role={user.avatar} size={38} />}
          <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-sm font-bold">{user?.nickname || user?.name}</div><div className="flex items-center gap-1 text-xs text-muted"><UserRound size={12} />{user && roleLabel[user.role]} profile</div></div>
        </NavLink>
        <div className="flex items-center gap-1">
          <NavLink to="/settings" onClick={go} className={({ isActive }) => cx(navCls({ isActive }), "flex-1")}><Gear size={18} />Settings</NavLink>
          <button onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} title={theme === "dark" ? "Light theme" : "Dark theme"}
            className="grid h-10 w-10 place-items-center rounded-ctl text-ink/80 hover:bg-tint">{theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}</button>
        </div>
      </div>

      <FloatingMenu anchor={menu?.anchor ?? null} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem icon={<Pencil size={15} />} onClick={() => { if (menu) { setRenaming(menu.chat); setTitle(menu.chat.title); } setMenu(null); }}>Rename</MenuItem>
        <MenuItem icon={<Trash2 size={15} />} danger onClick={() => { if (menu) setDeleting(menu.chat); setMenu(null); }}>Delete</MenuItem>
      </FloatingMenu>

      <Modal open={!!renaming} onClose={() => setRenaming(null)} title="Rename chat"
        footer={<><Button variant="secondary" onClick={() => setRenaming(null)}>Cancel</Button><Button form="rename-form" type="submit" loading={rename.isPending} disabled={!title.trim()}>Save</Button></>}>
        <form id="rename-form" onSubmit={(e) => { e.preventDefault(); if (renaming && title.trim()) rename.mutate({ id: renaming.id, title: title.trim() }); }}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} aria-label="Chat title" />
        </form>
      </Modal>
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} loading={remove.isPending} title="Delete this chat?"
        message={<>“{deleting?.title}” and all its messages will be permanently deleted. This can't be undone.</>}
        onConfirm={() => deleting && remove.mutate(deleting.id)} />
    </div>
  );
}
