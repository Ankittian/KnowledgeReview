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

// Styled here, not with ui-sdk web.css: its global link and data-slot rules restyle the rest of the app.
const itemCls =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm text-muted-foreground tabular-nums transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50";
const currentCls = "data-current:bg-primary data-current:font-medium data-current:text-primary-foreground data-current:hover:bg-primary";
const stepCls = "data-disabled:pointer-events-none data-disabled:opacity-40 [&_svg]:size-4";

/** URL-driven pager: pages are real links (work before JS, shareable, back button works). */
export function Pager({
  basePath,
  params,
  page,
  total,
  pageSize,
  label = "Pagination",
  showSizes = false,
  part = "all",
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
  /** "links" = just the page buttons (render above the list); "info" = range + rows-per-page (below); "all" = both */
  part?: "all" | "links" | "info";
}) {
  const router = useRouter();
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  if (part === "links" ? pageCount <= 1 : pageCount <= 1 && !(showSizes && total > PAGE_SIZES[0])) return null;
  const showInfo = part !== "links";
  const showLinks = part !== "info";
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
    <div className={part === "links" ? "flex justify-end" : "flex flex-col items-center justify-between gap-3 pt-2 sm:flex-row"}>
      {showInfo && (
      <p className="text-sm text-muted-foreground tabular-nums">
        Showing <span className="font-medium text-foreground">{from.toLocaleString()}–{to.toLocaleString()}</span> of{" "}
        <span className="font-medium text-foreground">{total.toLocaleString()}</span>
      </p>
      )}
      {showInfo && showSizes && (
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
      {showLinks && pageCount > 1 && (
      <Pagination aria-label={label} pageCount={pageCount} page={current} getHref={getHref}>
        <PaginationList className="flex items-center gap-1">
          {({ items }) => (
            <>
              <PaginationItem>
                <PaginationPrevious className={`${itemCls} ${stepCls}`} render={<Link href={getHref(Math.max(1, current - 1))} />}>
                  <ChevronLeftIcon />
                  <span className="sr-only">Previous page</span>
                </PaginationPrevious>
              </PaginationItem>
              {items.map((item) => (
                <PaginationItem key={item}>
                  {typeof item === "number" ? (
                    <PaginationLink className={`${itemCls} ${currentCls}`} page={item} render={<Link href={getHref(item)} />} />
                  ) : (
                    <PaginationEllipsis className="inline-flex size-8 items-center justify-center text-muted-foreground [&_svg]:size-4">
                      <EllipsisIcon />
                    </PaginationEllipsis>
                  )}
                </PaginationItem>
              ))}
              <PaginationItem>
                <PaginationNext className={`${itemCls} ${stepCls}`} render={<Link href={getHref(Math.min(pageCount, current + 1))} />}>
                  <span className="sr-only">Next page</span>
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
