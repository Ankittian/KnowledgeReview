"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeftIcon, ChevronRightIcon, EllipsisIcon } from "lucide-react";
import {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
} from "@ui-sdk/react/pagination";
import { PAGE_SIZE, PAGE_SIZES } from "@/lib/pagination";

/** URL-driven pager: pages are real links (work before JS, shareable, back button works). */
export function Pager({
  basePath,
  params,
  page,
  total,
  pageSize,
  label = "Pagination",
  showSizes = false,
}: {
  basePath: string;
  /** current filters, kept on every page link */
  params: Record<string, string | undefined>;
  page: number;
  total: number;
  pageSize: number;
  label?: string;
  /** offer a "Rows per page" choice (the page reads it back with parsePageSize) */
  showSizes?: boolean;
}) {
  const router = useRouter();
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  if (pageCount <= 1 && !(showSizes && total > PAGE_SIZES[0])) return null;
  const current = Math.min(page, pageCount);
  const from = (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, total);
  const getHref = (p: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
    if (showSizes && pageSize !== PAGE_SIZE) qs.set("size", String(pageSize));
    if (p > 1) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  // a new size starts again from page 1
  const sizeHref = (size: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
    if (size !== PAGE_SIZE) qs.set("size", String(size));
    const s = qs.toString();
    return s ? `${basePath}?${s}` : basePath;
  };

  return (
    <div className="flex flex-col items-center justify-between gap-3 pt-2 sm:flex-row">
      <p className="text-sm text-muted-foreground tabular-nums">
        Showing <span className="font-medium text-foreground">{from.toLocaleString()}–{to.toLocaleString()}</span> of{" "}
        <span className="font-medium text-foreground">{total.toLocaleString()}</span>
      </p>
      {showSizes && (
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Rows per page
          <select
            className="h-8 rounded-md border bg-background px-2 text-sm text-foreground"
            value={pageSize}
            onChange={(e) => router.push(sizeHref(Number(e.target.value)))}
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
      {pageCount > 1 && (
      <Pagination aria-label={label} pageCount={pageCount} page={current} getHref={getHref}>
        <PaginationList>
          {({ items }) => (
            <>
              <PaginationItem>
                <PaginationPrevious data-variant="ghost" render={<Link href={getHref(Math.max(1, current - 1))} />}>
                  <ChevronLeftIcon />
                  <span data-slot="visually-hidden">Previous page</span>
                </PaginationPrevious>
              </PaginationItem>
              {items.map((item) => (
                <PaginationItem key={item}>
                  {typeof item === "number" ? (
                    <PaginationLink data-variant="ghost" page={item} render={<Link href={getHref(item)} />} />
                  ) : (
                    <PaginationEllipsis>
                      <EllipsisIcon />
                    </PaginationEllipsis>
                  )}
                </PaginationItem>
              ))}
              <PaginationItem>
                <PaginationNext data-variant="ghost" render={<Link href={getHref(Math.min(pageCount, current + 1))} />}>
                  <span data-slot="visually-hidden">Next page</span>
                  <ChevronRightIcon />
                </PaginationNext>
              </PaginationItem>
            </>
          )}
        </PaginationList>
      </Pagination>
      )}
    </div>
  );
}
