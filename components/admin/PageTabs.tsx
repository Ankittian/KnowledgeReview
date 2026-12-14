"use client";

import { useId } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export interface PageTabItem {
  key: string;
  label: string;
  href: string;
  icon?: React.ReactNode;
  /** Small count shown after the label (for example open items). */
  count?: number;
}

/**
 * Sub-navigation for a page with several sections: a row of tabs above the content, which then uses the full width.
 * Tabs are plain links (`?tab=`), so they work with the back button and can be shared. Changing tab slides the
 * underline to the new tab and fades the new section in.
 */
export function PageTabs({ title, items, active, children, className }: { title?: string; items: PageTabItem[]; active: string; children: React.ReactNode; className?: string }) {
  const group = useId();
  return (
    <div className={cn("flex flex-col gap-6", className)}>
      <nav aria-label={title ?? "Sections"} className="border-b">
        <ul className="-mb-px flex gap-1 overflow-x-auto [scrollbar-width:none]" role="tablist">
          {items.map((i) => {
            const on = i.key === active;
            return (
              <li key={i.key} className="shrink-0">
                <Link
                  href={i.href}
                  role="tab"
                  aria-selected={on}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "relative flex items-center gap-2 rounded-t-md px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors [&_svg]:size-4 [&_svg]:shrink-0",
                    on ? "text-success" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                  )}
                >
                  <span className={cn(on ? "text-success" : "opacity-70")}>{i.icon}</span>
                  <span>{i.label}</span>
                  {i.count != null && i.count > 0 && <span className="rounded-full bg-primary/10 px-1.5 font-mono text-xs text-primary tabular-nums">{i.count}</span>}
                  {on && <motion.span layoutId={`${group}-bar`} className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-success" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {/* the section that changes: keyed by the active tab, so every switch plays the entrance */}
      <motion.div key={active} className="min-w-0" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
        {children}
      </motion.div>
    </div>
  );
}
