"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { ADMIN_ROOT, isActive, mainNav } from "./nav";

/** Phone tab bar (the desktop uses the sidebar). */
export function MobileTabBar({ isStaff, isCustomer = false }: { isStaff: boolean; isCustomer?: boolean }) {
  const path = usePathname();
  const items = isStaff ? [...mainNav(isCustomer), ADMIN_ROOT] : mainNav(isCustomer);
  return (
    <nav
      className="safe-bottom fixed inset-x-0 bottom-0 z-30 shrink-0 border-t bg-background/90 pt-1.5 backdrop-blur-lg group-has-[[data-chat-viewport]]/sidebar-wrapper:static supports-backdrop-filter:bg-background/75 md:hidden"
      aria-label="Main"
    >
      <ul className="mx-auto flex max-w-md items-stretch justify-around px-2">
        {items.map(({ href, label, icon: Icon }) => {
          const on = isActive(path, href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                data-tour={href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-lg py-1 text-[11px] font-medium transition-colors",
                  on ? "text-success" : "text-muted-foreground",
                )}
              >
                <span className="relative flex h-7 w-12 items-center justify-center">
                  {on && (
                    <motion.span
                      layoutId="tabbar-pill"
                      className="absolute inset-0 rounded-full bg-primary/12"
                      transition={{ type: "spring", stiffness: 500, damping: 38 }}
                    />
                  )}
                  <Icon className={cn("relative size-[18px]", on && "text-success")} />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
