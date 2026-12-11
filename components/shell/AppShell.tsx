import { cookies } from "next/headers";
import type { SessionUser } from "@/lib/auth/session";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getDb } from "@/db/client";
import { listConversations } from "@/lib/chat/service";
import { getActiveAnnouncement } from "@/lib/settings";
import { ChatListProvider } from "./ChatList";
import { AnnouncementBanner } from "./AnnouncementBanner";
import { EmailBanner } from "./EmailBanner";
import { AppSidebar } from "./AppSidebar";
import { MobileTabBar } from "./NavLinks";
import { TopBar } from "./TopBar";
import { WelcomeTour } from "./WelcomeTour";

export async function AppShell({ user, needsEmail = false, children }: { user: SessionUser; needsEmail?: boolean; children: React.ReactNode }) {
  const isStaff = user.role === "admin";
  const isAdmin = user.role === "admin";
  const isCustomer = user.role === "customer";
  const db = await getDb();
  const [announcement, chats] = await Promise.all([getActiveAnnouncement(db), listConversations(db, user.id)]);
  const sidebarOpen = (await cookies()).get("sidebar_state")?.value !== "false";

  return (
    <ChatListProvider initial={chats.map(({ id, title, roleUsed, updatedAt }) => ({ id, title, roleUsed, updatedAt: updatedAt.toISOString() }))}>
    <SidebarProvider defaultOpen={sidebarOpen} className="max-md:has-[[data-fit-viewport]]:h-dvh max-md:has-[[data-fit-viewport]]:flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <AppSidebar isStaff={isStaff} isAdmin={isAdmin} isCustomer={isCustomer} />
      <SidebarInset className="min-w-0 has-[[data-fit-viewport]]:min-h-0 has-[[data-fit-viewport]]:overflow-clip md:has-[[data-fit-viewport]]:h-dvh">
        <TopBar isStaff={isStaff} isAdmin={isAdmin} isCustomer={isCustomer} />
        {announcement && <AnnouncementBanner announcement={announcement} />}
        {needsEmail && <EmailBanner />}
        <div id="main-content" tabIndex={-1} className="flex-1 outline-none pb-24 has-[[data-fit-viewport]]:flex has-[[data-fit-viewport]]:min-h-0 has-[[data-fit-viewport]]:flex-col has-[[data-fit-viewport]]:pb-0 md:pb-10">
          {children}
        </div>
      </SidebarInset>
      <MobileTabBar isStaff={isStaff} isCustomer={isCustomer} />
      {!isCustomer && <WelcomeTour userId={user.id} name={user.displayName} />}
    </SidebarProvider>
    </ChatListProvider>
  );
}
