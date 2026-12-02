import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { adminItems } from "@/components/shell/nav";

export const metadata: Metadata = { title: "Administration" };

export default function AdminHome() {
  return (
    <nav aria-label="Administration sections" className="max-w-4xl">
      <ul className="grid gap-2 sm:grid-cols-2 sm:gap-3">
        {adminItems(true).map(({ href, label, icon: Icon, description }) => (
          <li key={href}>
            <Link href={href} className="flex h-full items-center gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:p-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <Icon aria-hidden className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{label}</span>
                <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{description}</span>
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
