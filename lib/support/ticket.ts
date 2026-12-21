/**
 * Force Intellect (FI) support portal client: log in with the shared service account, find a ticket by its yearly
 * document number and load its detail. Server-side only: FI_LOGIN_ID / FI_PASSWORD never reach the browser.
 * Port of ticket-api.py from the FIPL Support Agent prototype.
 */

export const FI_ATTACH_HOST = "api.forceintellect.com";

export interface TicketFile {
  name: string;
  url: string;
  size?: number | null;
}

/** Flat ticket: summary fields plus the first row of each detail table; attachment rows kept as `attachments`. */
export type FlatTicket = Record<string, unknown> & { attachments?: { DocName: string; Path: string; DocSize?: number | null }[] };

export class TicketError extends Error {
  constructor(
    message: string,
    public code: "not_configured" | "not_found" | "ambiguous" | "login_failed" | "portal_error",
  ) {
    super(message);
  }
}

const base = () => (process.env.FI_API_BASE?.trim() || `https://${FI_ATTACH_HOST}`).replace(/\/+$/, "");
const g = globalThis as unknown as { __kr_fi_token?: string | null };

async function login(): Promise<string> {
  const id = process.env.FI_LOGIN_ID?.trim();
  const pwd = process.env.FI_PASSWORD;
  if (!id || !pwd) throw new TicketError("The support portal login is not configured.", "not_configured");
  const res = await fetch(`${base()}/api/Security/LoginSelect`, {
    method: "POST",
    headers: { "content-type": "application/json", DataType: "json" },
    body: JSON.stringify({ LoginID: id, Pwd: pwd }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new TicketError(`The support portal login failed (${res.status}).`, "login_failed");
  const data = (await res.json().catch(() => ({}))) as { Token?: string };
  if (!data.Token) throw new TicketError("The support portal login failed.", "login_failed");
  return (g.__kr_fi_token = data.Token);
}

async function post<T>(path: string, body: unknown, retry = true): Promise<T> {
  const token = g.__kr_fi_token || (await login());
  const res = await fetch(`${base()}/api/Ticket/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", DataType: "json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  if (res.status === 401 && retry) {
    g.__kr_fi_token = null; // token expired: log in again once
    return post<T>(path, body, false);
  }
  if (!res.ok) throw new TicketError(`The support portal returned an error (${res.status}).`, "portal_error");
  return (await res.json()) as T;
}

type Row = Record<string, unknown>;

/** {summary, detail} -> one flat object (app.py `_flatten` of the prototype). */
export function flatten(summary: Row, detail: unknown): FlatTicket {
  const flat: FlatTicket = { ...summary };
  const tables = detail && typeof detail === "object" && !Array.isArray(detail) ? Object.values(detail as Row) : [detail];
  const files: NonNullable<FlatTicket["attachments"]> = [];
  for (const rows of tables) {
    if (!Array.isArray(rows) || !rows.length || typeof rows[0] !== "object" || rows[0] === null) continue;
    const first = rows[0] as Row;
    if ("DocName" in first && "Path" in first) {
      for (const r of rows as Row[]) files.push({ DocName: String(r.DocName ?? ""), Path: String(r.Path ?? ""), DocSize: (r.DocSize as number | null | undefined) ?? null });
      continue;
    }
    for (const [k, v] of Object.entries(first)) if (!(k in flat)) flat[k] = v;
  }
  if (files.length) flat.attachments = files;
  return flat;
}

/** Display number (e.g. 211226001) -> flat ticket with attachments. Throws TicketError. */
export async function getTicket(displayNo: string): Promise<FlatTicket> {
  const found = await post<{ Table?: Row[] }>("SPTKSearchData", { DocNoYearly: displayNo });
  const rows = found.Table ?? [];
  if (!rows.length) throw new TicketError(`Ticket ${displayNo} was not found.`, "not_found");
  const exact = rows.filter((r) => String(r.DocNoYearly ?? r.DocumentNoYearly ?? r["Ticket No"] ?? "") === displayNo);
  if (exact.length > 1) throw new TicketError(`${exact.length} tickets share the number ${displayNo}.`, "ambiguous");
  const summary = (exact[0] ?? rows[0]) as Row;
  const detail = await post<unknown>("SPTKLoadData", Number(summary.TicketNo));
  return flatten(summary, detail);
}

export const filesOf = (t: FlatTicket): TicketFile[] => (t.attachments ?? []).map((a) => ({ name: a.DocName, url: a.Path, size: a.DocSize ?? null }));

/** Yearly document numbers are digits only (e.g. 211226001). */
export const isDocNo = (s: string) => /^\d{4,15}$/.test(s);
