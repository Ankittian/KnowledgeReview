"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { ForceLogo } from "./Logo";
import { adminItems, isActive, mainNav, type NavItem } from "./nav";

export function AppSidebar({ isStaff, isAdmin, isCustomer = false }: { isStaff: boolean; isAdmin: boolean; isCustomer?: boolean }) {
  const path = usePathname();
  const { setOpenMobile } = useSidebar();

  // The highlight behind the open page is one shared element: opening another page slides it from the old item to the new one.
  const renderItems = (items: NavItem[]) =>
    items.map((i) => {
      const active = isActive(path, i.href);
      return (
        <SidebarMenuItem key={i.href}>
          {/* the highlight lives on the list item, not inside the button: the button clips anything that overflows it, which would hide the slide */}
          {active && <motion.span layoutId="sidebar-active-pill" className="absolute inset-0 rounded-md bg-sidebar-accent" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
          <SidebarMenuButton
            isActive={active}
            className="relative gap-[clamp(0.25rem,3.5cqw,0.5rem)] px-[clamp(0.25rem,3cqw,0.5rem)] text-[length:clamp(0.6875rem,calc(0.375rem+3.6cqw),0.875rem)] data-active:bg-transparent data-active:text-success [&_svg]:size-[clamp(0.75rem,7.5cqw,1rem)]"
            tooltip={i.label}
            render={<Link href={i.href} data-tour={i.href} onClick={() => setOpenMobile(false)} aria-current={active ? "page" : undefined} />}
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
            <SidebarMenu>{renderItems(mainNav(isCustomer))}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {isStaff && (
          <SidebarGroup>
            <SidebarGroupLabel>Administration</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>{renderItems(adminItems(isAdmin))}</SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
    </Sidebar>
  );
}
