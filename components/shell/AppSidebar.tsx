"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ChevronRight, Search, ShieldCheck, SquarePen } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  useSidebar,
} from "@/components/ui/sidebar";
import { ClearChatHistory, SidebarChats, useChatList } from "./ChatList";
import { ForceLogo } from "./Logo";
import { adminItems, isActive, mainNav, type NavItem } from "./nav";

const ADMIN_OPEN_KEY = "kr_sidebar_admin_open_v2";

export function AppSidebar({ isStaff, isAdmin, isCustomer = false }: { isStaff: boolean; isAdmin: boolean; isCustomer?: boolean }) {
  const path = usePathname();
  const { setOpenMobile } = useSidebar();
  const { activeId, resetChat } = useChatList();
  const [search, setSearch] = useState("");
  // Admin starts folded (open on an admin page); a choice the user makes is remembered per browser.
  const [adminOpen, setAdminOpen] = useState(false);
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(ADMIN_OPEN_KEY);
    } catch {}
    setAdminOpen(saved ? saved === "true" : path.startsWith("/admin"));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once on load
  }, []);
  const toggleAdmin = (open: boolean) => {
    setAdminOpen(open);
    try {
      localStorage.setItem(ADMIN_OPEN_KEY, String(open));
    } catch {}
  };
  // "New chat" stands in for the Chat tab; the chats themselves are listed under Chats.
  const newChat: NavItem = { href: "/chat", label: "New chat", icon: SquarePen };
  const workspace = [newChat, ...mainNav(isCustomer).filter((i) => i.href !== "/chat")];

  const itemCls =
    "relative gap-[clamp(0.25rem,3.5cqw,0.5rem)] px-[clamp(0.25rem,3cqw,0.5rem)] text-[length:clamp(0.6875rem,calc(0.375rem+3.6cqw),0.875rem)] data-active:bg-transparent data-active:text-success [&_svg]:size-[clamp(0.75rem,7.5cqw,1rem)]";
  const onAdminPage = path.startsWith("/admin");

  // The highlight behind the open page is one shared element: opening another page slides it from the old item to the new one.
  const renderItems = (items: NavItem[]) =>
    items.map((i) => {
      const active = i === newChat ? path === "/chat" && !activeId : isActive(path, i.href);
      return (
        <SidebarMenuItem key={i.href}>
          {/* the highlight lives on the list item, not inside the button: the button clips anything that overflows it, which would hide the slide */}
          {active && <motion.span layoutId="sidebar-active-pill" className="absolute inset-0 rounded-md bg-sidebar-accent" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
          <SidebarMenuButton
            isActive={active}
            className={itemCls}
            tooltip={i.label}
            render={<Link href={i.href} data-tour={i.href} onClick={() => {
                  setOpenMobile(false);
                  if (i === newChat) resetChat.current?.();
                }}
                aria-current={active ? "page" : undefined} />}
          >
            <i.icon />
            <span>{i.label}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      );
    });

  return (
    <Sidebar collapsible="offcanvas" variant="sidebar" resizeStorageKey="kr_workspace_sidebar_width">
      <SidebarHeader className="@container">
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex px-2 py-1">
              <ForceLogo className="h-6 max-w-[max(0px,calc(100cqw-1rem))] lg:h-8 xl:h-9" />
            </div>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="@container [&_[data-sidebar=group-label]]:text-[length:clamp(0.625rem,calc(0.375rem+2.8cqw),0.75rem)]">
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {renderItems(workspace)}
              {isStaff && (
                // Admin pages fold under one item in the Workspace list.
                <Collapsible open={adminOpen} onOpenChange={toggleAdmin} render={<SidebarMenuItem />}>
                  {onAdminPage && !adminOpen && (
                    <motion.span layoutId="sidebar-active-pill" className="absolute inset-x-0 top-0 h-8 rounded-md bg-sidebar-accent" transition={{ type: "spring", stiffness: 500, damping: 40 }} />
                  )}
                  <SidebarMenuButton
                    render={<CollapsibleTrigger />}
                    isActive={onAdminPage && !adminOpen}
                    className={`group/admin ${itemCls}`}
                    tooltip="Admin"
                  >
                    <ShieldCheck />
                    <span>Admin</span>
                    <ChevronRight className="ml-auto transition-transform duration-200 group-data-[panel-open]/admin:rotate-90" />
                  </SidebarMenuButton>
                  <CollapsibleContent className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-[ending-style]:h-0 data-[starting-style]:h-0">
                    <SidebarMenuSub className="mr-0 pr-0">{renderItems(adminItems(isAdmin))}</SidebarMenuSub>
                  </CollapsibleContent>
                </Collapsible>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Chats</SidebarGroupLabel>
          <ClearChatHistory />
          <SidebarGroupContent className="space-y-2">
            <div className="relative px-0.5">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <SidebarInput className="pl-7" placeholder="Search chats" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search chats by title" />
            </div>
            <SidebarChats search={search} showRole={isAdmin} />
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
