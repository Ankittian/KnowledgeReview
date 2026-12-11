import type { Metadata } from "next";
import { AccountsTab } from "@/components/admin/people/AccountsTab";
import { parsePage, parsePageSize } from "@/lib/pagination";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = { title: "People" };

/** Accounts only, at full width (the per-employee Knowledge tab was removed). */
export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ page?: string; size?: string }> }) {
  await requireRole(["admin"]);
  const { page, size } = await searchParams;
  return <AccountsTab page={parsePage(page)} size={parsePageSize(size)} />;
}
