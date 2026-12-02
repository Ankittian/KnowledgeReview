"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { adminItems, isActive } from "@/components/shell/nav";

export function AdminHeader() {
  const path = usePathname();
  const sections = adminItems(true);
  const item = sections.find((section) => isActive(path, section.href));

  return (
    <PageHeader
      eyebrow={item && "Administration"}
      title={item?.label ?? "Administration"}
      description={item?.description}
      actions={item && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button type="button" variant="outline" className="md:hidden" />}>
            Admin sections <ChevronDown aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-48">
            {sections.map(({ href, label, icon: Icon }) => (
              <DropdownMenuItem
                key={href}
                className="min-h-9 aria-[current=page]:bg-accent aria-[current=page]:font-semibold"
                render={<Link href={href} aria-current={href === item.href ? "page" : undefined} />}
              >
                <Icon aria-hidden /> {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    />
  );
}
