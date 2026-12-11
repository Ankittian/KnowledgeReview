"use client";

import Link from "next/link";
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { ConvItem } from "@/components/chat/ChatApp";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SidebarMenu, SidebarMenuAction, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";

/** The signed-in user's chats, shared by the sidebar (which lists them) and the chat page (which adds to them). */
interface ChatListState {
  convs: ConvItem[];
  setConvs: React.Dispatch<React.SetStateAction<ConvItem[]>>;
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  /** Set by the open chat page: clears it for a new chat when its URL was swapped with history.replaceState. */
  resetChat: React.RefObject<(() => void) | null>;
}

const ChatListContext = createContext<ChatListState | null>(null);

export function ChatListProvider({ initial, children }: { initial: ConvItem[]; children: ReactNode }) {
  const [convs, setConvs] = useState(initial);
  const [activeId, setActiveId] = useState<string | null>(null);
  const resetChat = useRef<(() => void) | null>(null);
  const value = useMemo(() => ({ convs, setConvs, activeId, setActiveId, resetChat }), [convs, activeId]);
  return <ChatListContext.Provider value={value}>{children}</ChatListContext.Provider>;
}

export function useChatList() {
  const ctx = useContext(ChatListContext);
  if (!ctx) throw new Error("useChatList needs a ChatListProvider");
  return ctx;
}

async function call(url: string, init: RequestInit) {
  const res = await fetch(url, { ...init, headers: { "content-type": "application/json" } });
  if (res.status === 401) window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Request failed (${res.status})`);
}

const STEP = 30;
const ROLE_LABEL: Record<string, string> = { technical: "Technical", functional: "Functional", product: "Product" };

/** Chat history list for the sidebar: open, rename, delete, search, show more. */
export function SidebarChats({ search, showRole }: { search: string; showRole: boolean }) {
  const { convs, setConvs, activeId } = useChatList();
  const { setOpenMobile } = useSidebar();
  const [limit, setLimit] = useState(STEP);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; title: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? convs.filter((c) => c.title.toLowerCase().includes(q)) : convs;
  }, [convs, search]);
  // the open chat always stays in view, even when it is older than the shown ones
  const visible = useMemo(() => {
    const head = filtered.slice(0, limit);
    const open = activeId && !head.some((c) => c.id === activeId) ? filtered.find((c) => c.id === activeId) : undefined;
    return open ? [...head, open] : head;
  }, [filtered, limit, activeId]);

  async function saveRename() {
    if (!renaming) return;
    const title = renaming.title.trim();
    if (!title) return setRenaming(null);
    try {
      await call(`/api/chat/conversations/${renaming.id}`, { method: "PATCH", body: JSON.stringify({ title }) });
      setConvs((cs) => cs.map((c) => (c.id === renaming.id ? { ...c, title } : c)));
      setRenaming(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't rename this chat.");
    }
  }

  async function remove(id: string) {
    try {
      await call(`/api/chat/conversations/${id}`, { method: "DELETE" });
      setConvs((cs) => cs.filter((c) => c.id !== id));
      if (activeId === id) window.location.href = "/chat";
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't delete this chat.");
    }
  }

  return (
    <>
      <SidebarMenu data-testid="conversation-list">
        {filtered.length === 0 && (
          <li className="px-2 py-4 text-xs text-muted-foreground">{convs.length ? "No chats match." : "No chats yet."}</li>
        )}
        {visible.map((c) =>
          renaming?.id === c.id ? (
            <SidebarMenuItem key={c.id}>
              <form
                className="flex gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveRename();
                }}
              >
                <Input
                  autoFocus
                  className="h-8"
                  value={renaming.title}
                  maxLength={120}
                  onChange={(e) => setRenaming({ ...renaming, title: e.target.value })}
                  onKeyDown={(e) => e.key === "Escape" && setRenaming(null)}
                  aria-label="Chat title"
                />
                <Button type="submit" size="sm" variant="outline" className="h-8">
                  Save
                </Button>
              </form>
            </SidebarMenuItem>
          ) : (
            <SidebarMenuItem key={c.id}>
              <SidebarMenuButton
                isActive={activeId === c.id}
                size={showRole ? "lg" : "default"}
                className="pr-8"
                render={<Link href={`/chat/${c.id}`} onClick={() => setOpenMobile(false)} aria-current={activeId === c.id ? "page" : undefined} />}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{c.title}</span>
                  {showRole && <span className="truncate text-xs text-muted-foreground">{ROLE_LABEL[c.roleUsed] ?? c.roleUsed}</span>}
                </span>
              </SidebarMenuButton>
              <DropdownMenu>
                <DropdownMenuTrigger render={<SidebarMenuAction showOnHover aria-label={`Actions for ${c.title}`} />}>
                  <MoreHorizontal />
                </DropdownMenuTrigger>
                <DropdownMenuContent side="right" align="start" className="w-36">
                  <DropdownMenuItem onClick={() => setRenaming({ id: c.id, title: c.title })}>
                    <Pencil /> Rename
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setConfirmDelete({ id: c.id, title: c.title })}>
                    <Trash2 /> Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          ),
        )}
        {filtered.length > limit && (
          <SidebarMenuItem>
            <SidebarMenuButton className="text-muted-foreground" onClick={() => setLimit((n) => n + STEP)} data-testid="show-more-chats">
              Show more ({filtered.length - limit} older)
            </SidebarMenuButton>
          </SidebarMenuItem>
        )}
      </SidebarMenu>

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this chat?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete ? <span className="font-medium text-foreground">“{confirmDelete.title}”</span> : null} will be removed from your list.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const target = confirmDelete;
                setConfirmDelete(null);
                if (target) void remove(target.id);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
