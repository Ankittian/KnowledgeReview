/**
 * Decides which parts of a support ticket the model sees. Allowlist only: a field the model does not need is never
 * copied, so unknown portal fields (customer, contact, assignee, SLA data) cannot leak. Emails and phone numbers are
 * masked. Port of ticket_context.py.
 */
import type { FlatTicket } from "./ticket";

const FIELDS: Record<string, string[]> = {
  ticket_id: ["Ticket No", "DocumentNoYearly", "ticket_id", "id"],
  subject: ["IssueSubject", "subject", "title"],
  description: ["IssueDescription", "description", "body"],
  product: ["ProductName"],
  module: ["ModuleName", "module"],
  screen: ["FormName", "form", "screen"],
  issue_type: ["IssueTypeName"],
  version: ["version", "product_version", "build", "release"],
  priority: ["PriorityName", "priority"],
  status: ["StatusName", "status"],
  stage: ["StageName"],
  reopen_reason: ["TicketReopenReason"],
  solution: ["SolutionDescription", "Solution Description"],
  error_text: ["error", "error_message", "error_text"],
  steps: ["steps", "steps_to_reproduce"],
};
const THREAD_KEYS = ["comments", "conversation", "replies", "thread", "history", "messages"];
const THREAD_TEXT = ["text", "body", "comment", "message", "content"];
const THREAD_ROLE = ["author_type", "role", "type", "by", "sender_type"];
const ATTACHMENT_NAME = ["DocName", "name", "file_name", "filename"];

const MAX_THREAD = 8;
const MAX_CHARS = 1500;

type Obj = Record<string, unknown>;

function first(d: Obj, keys: string[]): unknown {
  const lower = new Map(Object.entries(d).map(([k, v]) => [k.toLowerCase(), v]));
  for (const k of keys) {
    const v = lower.get(k.toLowerCase());
    if (v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)) return v;
  }
  return null;
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

export function clean(text: unknown, limit = MAX_CHARS): string {
  let t = String(text ?? "").replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, "\n");
  t = t.replace(/<[^>]+>/g, " ").replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m);
  t = t
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => !l.startsWith(">"))
    .join("\n");
  t = t.replace(/^(on .{5,80} wrote:|-{2,}\s*original message.*|from:.*sent:.*)$[\s\S]*/im, "");
  t = t.replace(/^(regards|thanks|thank you|best regards|warm regards)[,!. ]*$[\s\S]*/im, "");
  t = t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]");
  t = t.replace(/(\+\d[\d\s-]{8,}\d)|(\b[6-9]\d{9}\b)/g, "[phone]");
  t = t.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return t.length <= limit ? t : `${t.slice(0, limit)} …[truncated]`;
}

/** The allowlisted, cleaned view of the ticket (what the model sees). */
export function extract(ticket: FlatTicket) {
  const out: Record<string, string> = {};
  for (const [k, names] of Object.entries(FIELDS)) {
    const v = first(ticket, names);
    if (v !== null) out[k] = clean(v, 4000);
  }
  const thread = first(ticket, THREAD_KEYS);
  const msgs: { from: string; text: string }[] = [];
  if (Array.isArray(thread)) {
    for (const m of thread) {
      if (!m || typeof m !== "object") continue;
      const text = clean(first(m as Obj, THREAD_TEXT));
      if (text) msgs.push({ from: String(first(m as Obj, THREAD_ROLE) ?? "unknown"), text });
    }
  }
  const files = (ticket.attachments ?? []) as unknown[];
  const names = files.map((f) => String(f && typeof f === "object" ? first(f as Obj, ATTACHMENT_NAME) : f)).slice(0, 10);
  return { fields: out, thread: msgs.slice(-MAX_THREAD), attachmentNames: names };
}

/** The ticket rendered as text for the model, inside <ticket> tags. */
export function buildContext(ticket: FlatTicket): string {
  const v = extract(ticket);
  const lines = ["<ticket>"];
  for (const k of Object.keys(FIELDS)) if (k in v.fields) lines.push(`${k}: ${v.fields[k]}`);
  if (v.thread.length) {
    lines.push("", "conversation (oldest to newest):");
    for (const m of v.thread) lines.push(`[${m.from}] ${m.text}`);
  }
  if (v.attachmentNames.length) lines.push("", `attachments (images and PDFs are shown to you with this message; other files are listed by name only): ${v.attachmentNames.join(", ")}`);
  lines.push("</ticket>");
  return lines.join("\n");
}

/** Short label for the chat title: "Ticket 211226001 · ERP is not working on client laptops". */
export function ticketTitle(ticket: FlatTicket, docNo: string): string {
  const subject = clean(first(ticket, FIELDS.subject), 80).replace(/\s+/g, " ");
  return subject ? `Ticket ${docNo} · ${subject}` : `Ticket ${docNo}`;
}

const LABELS: Record<string, string> = {
  ticket_id: "Ticket",
  subject: "Subject",
  description: "Description",
  product: "Product",
  module: "Module",
  screen: "Screen",
  issue_type: "Issue type",
  version: "Version",
  priority: "Priority",
  status: "Status",
  stage: "Stage",
  reopen_reason: "Reopen reason",
  solution: "Solution",
  error_text: "Error",
  steps: "Steps",
};

/** The pinned ticket text as label/value rows for the ticket card: the same masked fields the model sees, nothing more. */
export function ticketFields(context: string): { label: string; value: string }[] {
  const rows: { key: string; value: string }[] = [];
  for (const line of context.split("\n")) {
    if (line === "<ticket>") continue;
    if (!line.trim() || line.startsWith("conversation (") || line.startsWith("attachments (") || line === "</ticket>") break;
    const m = /^([a-z_]+): ?(.*)$/.exec(line);
    if (m && m[1] in LABELS) rows.push({ key: m[1], value: m[2] });
    else if (rows.length) rows[rows.length - 1].value += `\n${line}`; // a multi-line value
  }
  return rows.map((r) => ({ label: LABELS[r.key], value: r.value }));
}
