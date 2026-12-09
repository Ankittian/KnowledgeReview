export const PAGE_SIZE = 25;
export const PAGE_SIZES = [10, 25, 50, 100] as const;

export const parsePage = (v: string | undefined) => Math.max(1, Math.floor(Number(v)) || 1);

/** Rows per page from ?size=, limited to the offered sizes. */
export const parsePageSize = (v: string | undefined) => PAGE_SIZES.find((s) => s === Number(v)) ?? PAGE_SIZE;
