import {
  BarChart3,
  Database,
  Layers,
  LifeBuoy,
  MessageSquare,
  MessagesSquare,
  Search,
  Settings2,
  ShieldCheck,
  GalleryHorizontalEnd,
  Trophy,
  Users,
  type LucideIcon,
  Network,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  description?: string;
}

export const MAIN_NAV: NavItem[] = [
  { href: "/chat", label: "Chat", icon: MessageSquare, description: "Ask questions about SpectrumERP" },
  { href: "/support", label: "Support", icon: LifeBuoy, description: "Answer a support ticket with the knowledge base" },
  { href: "/today", label: "Today", icon: Layers, description: "Review today’s flashcards" },
  { href: "/progress", label: "Progress", icon: BarChart3, description: "Your streak and knowledge by area" },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy, description: "Points from correct answers" },
  { href: "/browse", label: "Browse cards", icon: Search, description: "Search and study every card" },
];

/** Customers see the chat only (plus account/profile via the user menu). */
export const mainNav = (isCustomer: boolean) => (isCustomer ? MAIN_NAV.filter((i) => i.href === "/chat") : MAIN_NAV);

/** Admin + reviewer sections. `adminOnly` items are hidden from reviewers. */
export const ADMIN_NAV: (NavItem & { adminOnly?: boolean })[] = [
  { href: "/admin/people", label: "People", icon: Users, adminOnly: true, description: "Accounts, roles and access" },
  { href: "/admin/chats", label: "All chats", icon: MessagesSquare, adminOnly: true, description: "Every assistant conversation" },
  { href: "/admin/review", label: "Card Feedbacks", icon: GalleryHorizontalEnd, description: "Flagged cards and suggested corrections, worst first" },
  { href: "/admin/graph", label: "Knowledge graph", icon: Network, adminOnly: true, description: "Explore the Neo4j knowledge graph" },
  { href: "/admin/settings", label: "Settings", icon: Settings2, adminOnly: true, description: "Daily limit, banner, email and exports" },
];

export const ADMIN_ROOT: NavItem = { href: "/admin", label: "Admin", icon: ShieldCheck };
export const KB_ICON = Database;

export const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

export function adminItems(isAdmin: boolean) {
  return ADMIN_NAV.filter((i) => isAdmin || !i.adminOnly);
}

/** Title for the current path, used by the top-bar breadcrumb. */
export function sectionFor(path: string): { group: string | null; label: string } {
  if (isActive(path, "/profile") || isActive(path, "/account")) return { group: null, label: "Profile" };
  const a = ADMIN_NAV.find((i) => isActive(path, i.href));
  if (a) return { group: "Admin", label: a.label };
  if (path === ADMIN_ROOT.href) return { group: null, label: ADMIN_ROOT.label };
  const m = MAIN_NAV.find((i) => isActive(path, i.href));
  return { group: null, label: m?.label ?? "Knowledge Review" };
}
