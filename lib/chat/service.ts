import { and, asc, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { query, type DB } from "@/db/client";
import { activityLog, chatFeedback, chatMessages, chatToolCalls, conversations, roles, users } from "@/db/schema";
import { DEFAULT_ANSWER_ROLE, DEFAULT_KB_SOURCE, kgNewConfigured, kgNewCustomerConfigured, type AnswerRole, type KbSource } from "./config";
import type { ReplayTurn } from "./prompts";

/**
 * Data access for the chat. Every function that takes a `userId` only ever touches that user's rows: a conversation or
 * message id belonging to someone else behaves exactly like one that does not exist.
 */

export type Conversation = typeof conversations.$inferSelect;
export type ChatMessage = typeof chatMessages.$inferSelect;

export interface ConversationListItem {
  id: string;
  title: string;
  roleUsed: AnswerRole;
  kbSource: KbSource;
  updatedAt: Date;
}

export interface MessageView {
  id: number;
  sender: "user" | "assistant";
  content: string;
  status: "ok" | "streaming" | "stopped" | "error";
  errorCode: string | null;
  createdAt: string;
  feedback: { value: "up" | "down"; comment: string | null } | null;
}

/** Answer style when the admin has not picked one: follow the account role (technical users get technical answers). */
export function defaultAnswerRole(accountRole: string | null | undefined): AnswerRole {
  return accountRole === "technical" ? "technical" : DEFAULT_ANSWER_ROLE; // customers follow the functional behaviour
}

/** General users answer in their admin-assigned style, else in their account role. Admins choose per conversation (REQ-ROLE-01, 04). */
export async function getAnswerRole(db: DB, userId: string): Promise<AnswerRole> {
  const [r] = await db
    .select({ style: users.answerRole, account: roles.name })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(eq(users.id, userId));
  if (r?.account === "customer") return "functional"; // customers have no answer-style choice
  return r?.style ?? defaultAnswerRole(r?.account);
}

/** Who changed it is recorded by the admin action's `user_answer_role_changed` audit event. */
export async function setAnswerRole(db: DB, userId: string, role: AnswerRole): Promise<void> {
  await db.update(users).set({ answerRole: role }).where(eq(users.id, userId));
}

/** True when the account role is `customer`. */
export async function isCustomerUser(db: DB, userId: string): Promise<boolean> {
  const [r] = await db.select({ account: roles.name }).from(users).innerJoin(roles, eq(roles.id, users.roleId)).where(eq(users.id, userId));
  return r?.account === "customer";
}

/**
 * Why a conversation can no longer be continued, or null when it can: the KB server (or, for chats opened as a customer,
 * the customer token) is not configured, or a customer account is looking at a chat it did not open as a customer.
 * The chat stays visible either way; send and retry are refused on the server.
 */
export async function kbReadOnly(db: DB, conv: Pick<Conversation, "userId" | "asCustomer">): Promise<KbReadOnly> {
  // A chat opened as a customer keeps the customer token, so it needs that token whoever the user is now.
  if (conv.asCustomer && !kgNewCustomerConfigured()) return "unconfigured";
  // A customer can only continue chats they opened as a customer: older chats would run on the technical/functional
  // token, so they stay read-only.
  if (await isCustomerUser(db, conv.userId)) return conv.asCustomer ? null : "unconfigured";
  return kgNewConfigured() ? null : "unconfigured";
}
export type KbReadOnly = null | "unconfigured";

export async function listConversations(db: DB, userId: string): Promise<ConversationListItem[]> {
  return db
    .select({ id: conversations.id, title: conversations.title, roleUsed: conversations.roleUsed, kbSource: conversations.kbSource, updatedAt: conversations.updatedAt })
    .from(conversations)
    .where(and(eq(conversations.userId, userId), isNull(conversations.deletedAt)))
    .orderBy(desc(conversations.updatedAt))
    .limit(500);
}

export async function getOwnConversation(db: DB, userId: string, id: string): Promise<Conversation | null> {
  if (!isUuid(id)) return null;
  const [c] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId), isNull(conversations.deletedAt)));
  return c ?? null;
}

export async function createConversation(db: DB, userId: string, title: string, role: AnswerRole, kbSource: KbSource = DEFAULT_KB_SOURCE, asCustomer = false): Promise<Conversation> {
  const [c] = await db.insert(conversations).values({ userId, title, roleUsed: role, kbSource, asCustomer }).returning();
  return c;
}

export async function renameConversation(db: DB, userId: string, id: string, title: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const r = await db
    .update(conversations)
    .set({ title })
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId), isNull(conversations.deletedAt)))
    .returning({ id: conversations.id });
  return r.length > 0;
}

/**
 * Permanently delete conversations with their messages, tool calls and feedback. Their activity-log rows stay (the
 * daily question limit and the audit trail count them) but lose the question text and titles they carried.
 */
export async function purgeConversations(db: DB, ids: string[]): Promise<void> {
  if (!ids.length) return;
  await db.transaction(async (tx) => {
    const msgs = tx.select({ id: chatMessages.id }).from(chatMessages).where(inArray(chatMessages.conversationId, ids));
    await tx.delete(chatFeedback).where(inArray(chatFeedback.messageId, msgs));
    await tx.delete(chatToolCalls).where(inArray(chatToolCalls.messageId, msgs));
    await tx.delete(chatMessages).where(inArray(chatMessages.conversationId, ids));
    await tx.delete(conversations).where(inArray(conversations.id, ids));
    await tx
      .update(activityLog)
      .set({ details: sql`${activityLog.details} - 'text' - 'title'` })
      .where(and(inArray(activityLog.action, CHAT_EVENTS), inArray(sql`${activityLog.details}->>'conversationId'`, ids)));
  });
}

const CHAT_EVENTS = ["chat_prompt", "chat_renamed", "chat_deleted"];

/** Permanently delete a user's chats last used before `before` (all of them when null). Returns the ids deleted. */
export async function deleteConversationsBefore(db: DB, userId: string, before: Date | null, beforeDelete?: (id: string) => void): Promise<string[]> {
  const rows = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.userId, userId), before ? lt(conversations.updatedAt, before) : undefined));
  const ids = rows.map((r) => r.id);
  if (beforeDelete) ids.forEach((id) => beforeDelete(id));
  await purgeConversations(db, ids);
  return ids;
}

/** Messages of a conversation with the viewer's feedback. Caller must have checked access to the conversation. */
export async function loadMessages(db: DB, conversationId: string, viewerId: string): Promise<MessageView[]> {
  const rows = await db.select().from(chatMessages).where(eq(chatMessages.conversationId, conversationId)).orderBy(asc(chatMessages.id));
  const ids = rows.filter((r) => r.sender === "assistant").map((r) => r.id);
  const fb = ids.length
    ? await db.select().from(chatFeedback).where(and(inArray(chatFeedback.messageId, ids), eq(chatFeedback.userId, viewerId)))
    : [];
  const byMsg = new Map(fb.map((f) => [f.messageId, f]));
  return rows.map((r) => ({
    id: r.id,
    sender: r.sender,
    content: r.content,
    status: r.status,
    errorCode: r.errorCode,
    createdAt: r.createdAt.toISOString(),
    feedback: byMsg.has(r.id) ? { value: byMsg.get(r.id)!.value, comment: byMsg.get(r.id)!.comment } : null,
  }));
}

/** A message plus its conversation, only if the conversation belongs to `userId` and is not deleted. */
export async function getOwnMessage(db: DB, userId: string, messageId: number) {
  const [r] = await db
    .select({ message: chatMessages, conversation: conversations })
    .from(chatMessages)
    .innerJoin(conversations, eq(conversations.id, chatMessages.conversationId))
    .where(and(eq(chatMessages.id, messageId), eq(conversations.userId, userId), isNull(conversations.deletedAt)));
  return r ?? null;
}

export async function insertMessage(db: DB, v: typeof chatMessages.$inferInsert): Promise<ChatMessage> {
  const [m] = await db.insert(chatMessages).values(v).returning();
  return m;
}

/** Questions asked today (server day) by this user, for the daily limit (REQ-HARN-06). */
export async function questionsToday(db: DB, userId: string): Promise<number> {
  const [{ n }] = await query<{ n: number }>(
    db,
    // counted from the activity log, not chat_messages: deleting chats must not hand back today's questions
    sql`SELECT count(*)::int AS n FROM activity_log
        WHERE user_id = ${userId} AND action = 'chat_prompt' AND created_at >= date_trunc('day', now())`,
  );
  return n;
}

/** Earlier completed turns, oldest first, for replay when the Claude session cannot be resumed. */
export async function replayHistory(db: DB, conversationId: string, beforeMessageId: number, maxTurns: number): Promise<ReplayTurn[]> {
  const rows = await db
    .select({ id: chatMessages.id, sender: chatMessages.sender, content: chatMessages.content, status: chatMessages.status })
    .from(chatMessages)
    .where(and(eq(chatMessages.conversationId, conversationId), sql`${chatMessages.id} < ${beforeMessageId}`))
    .orderBy(desc(chatMessages.id))
    .limit(maxTurns * 2 + 2);
  return rows
    .reverse()
    .filter((r) => r.content.trim() && (r.sender === "user" || r.status === "ok" || r.status === "stopped"))
    .map((r) => ({ sender: r.sender, content: r.content.slice(0, 6000) }));
}

export async function saveFeedback(db: DB, userId: string, messageId: number, value: "up" | "down", comment: string | null) {
  await db
    .insert(chatFeedback)
    .values({ messageId, userId, value, comment })
    .onConflictDoUpdate({ target: [chatFeedback.messageId, chatFeedback.userId], set: { value, comment, updatedAt: new Date() } });
}

/** Undo a thumbs up/down: removes the viewer's own feedback on an answer. */
export async function deleteFeedback(db: DB, userId: string, messageId: number) {
  await db.delete(chatFeedback).where(and(eq(chatFeedback.messageId, messageId), eq(chatFeedback.userId, userId)));
}

export async function insertToolCalls(db: DB, rows: (typeof chatToolCalls.$inferInsert)[]) {
  if (rows.length) await db.insert(chatToolCalls).values(rows);
}

// ---------------------------------------------------------------- admin: all chats (REQ-CHAT-06)

export interface AdminChatFilter {
  /** Free-text search over the chat title, the message text and the user's name or username. */
  q?: string;
  userId?: string;
  role?: AnswerRole;
  kb?: KbSource;
  from?: string; // yyyy-mm-dd
  to?: string;
  feedback?: "up" | "down" | "any" | "none";
  /** Intent classifier refusals: "any" = at least one blocked answer, otherwise that blocked_category. */
  blocked?: "any" | BlockedFilter;
  includeDeleted?: boolean;
}

/** Values of chat_messages.blocked_category (the intent classifier's categories plus "classifier_error"). */
export const BLOCKED_FILTERS = ["jailbreak", "out_of_domain", "restricted_object", "classifier_error"] as const;
export type BlockedFilter = (typeof BLOCKED_FILTERS)[number];
export const isBlockedFilter = (v: unknown): v is "any" | BlockedFilter => v === "any" || (BLOCKED_FILTERS as readonly string[]).includes(v as string);

export interface AdminChatRow {
  id: string;
  title: string;
  roleUsed: AnswerRole;
  /** Opened by a customer account: its answer style is shown as "customer". */
  asCustomer: boolean;
  kbSource: KbSource;
  username: string;
  displayName: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  questions: number;
  ups: number;
  downs: number;
  errors: number;
  tokens: number;
  /** Answers the intent classifier refused, and their distinct categories. */
  blocked: number;
  blockedCategories: string[];
}

export async function adminListChats(db: DB, f: AdminChatFilter): Promise<AdminChatRow[]> {
  return (await adminChatsQuery(db, f, 300, 0)).rows;
}

export interface AdminChatTotals {
  chats: number;
  questions: number;
  ups: number;
  downs: number;
  tokens: number;
}

/** One page of the admin chat list, plus totals over every chat the filter matches. */
export async function adminListChatsPage(db: DB, f: AdminChatFilter, page: number, pageSize: number) {
  const r = await adminChatsQuery(db, f, pageSize, (page - 1) * pageSize);
  if (r.rows.length > 0 || page === 1) return { ...r, page };
  // a page past the end (filters changed): fall back to the last page instead of an empty one
  const first = await adminChatsQuery(db, f, pageSize, 0);
  const last = Math.max(1, Math.ceil(first.totals.chats / pageSize));
  return last === 1 ? { ...first, page: 1 } : { ...(await adminChatsQuery(db, f, pageSize, (last - 1) * pageSize)), page: last };
}

async function adminChatsQuery(db: DB, f: AdminChatFilter, limit: number, offset: number): Promise<{ rows: AdminChatRow[]; totals: AdminChatTotals }> {
  const conds = [sql`true`];
  if (f.userId && isUuid(f.userId)) conds.push(sql`c.user_id = ${f.userId}`);
  const q = f.q?.trim().slice(0, 100);
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    conds.push(sql`(c.title ILIKE ${like} OR u.display_name ILIKE ${like} OR u.username ILIKE ${like}
                    OR EXISTS (SELECT 1 FROM chat_messages s WHERE s.conversation_id = c.id AND s.content ILIKE ${like}))`);
  }
  if (f.role) conds.push(sql`c.role_used = ${f.role}`);
  if (f.kb) conds.push(sql`c.kb_source = ${f.kb}`);
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) conds.push(sql`c.updated_at >= ${f.from}::date`);
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) conds.push(sql`c.created_at < ${f.to}::date + 1`);
  if (!f.includeDeleted) conds.push(sql`c.deleted_at IS NULL`);
  if (f.blocked === "any") conds.push(sql`EXISTS (SELECT 1 FROM chat_messages b WHERE b.conversation_id = c.id AND b.blocked_category IS NOT NULL)`);
  else if (f.blocked && isBlockedFilter(f.blocked))
    conds.push(sql`EXISTS (SELECT 1 FROM chat_messages b WHERE b.conversation_id = c.id AND b.blocked_category = ${f.blocked})`);
  const fbFilter =
    f.feedback === "up" ? sql`WHERE ups > 0`
    : f.feedback === "down" ? sql`WHERE downs > 0`
    : f.feedback === "any" ? sql`WHERE ups + downs > 0`
    : f.feedback === "none" ? sql`WHERE ups + downs = 0`
    : sql``;
  const raw = await query<AdminChatRow & { total: number; sumQ: number; sumUps: number; sumDowns: number; sumTokens: number }>(
    db,
    sql`WITH m AS (
          SELECT conversation_id,
                 count(*) FILTER (WHERE sender = 'user')::int AS questions,
                 count(*) FILTER (WHERE status = 'error')::int AS errors,
                 coalesce(sum(coalesce(tokens_in, 0) + coalesce(tokens_out, 0)), 0)::int AS tokens,
                 count(*) FILTER (WHERE blocked_category IS NOT NULL)::int AS blocked,
                 coalesce(array_agg(DISTINCT blocked_category) FILTER (WHERE blocked_category IS NOT NULL), '{}') AS blocked_categories
          FROM chat_messages GROUP BY conversation_id
        ), fb AS (
          SELECT cm.conversation_id,
                 count(*) FILTER (WHERE f.value = 'up')::int AS ups,
                 count(*) FILTER (WHERE f.value = 'down')::int AS downs
          FROM chat_feedback f JOIN chat_messages cm ON cm.id = f.message_id GROUP BY cm.conversation_id
        ), rows AS (
          SELECT c.id, c.title, c.role_used AS "roleUsed", c.as_customer AS "asCustomer", c.kb_source AS "kbSource", u.username, u.display_name AS "displayName",
                 c.created_at AS "createdAt", c.updated_at AS "updatedAt", c.deleted_at AS "deletedAt",
                 coalesce(m.questions, 0) AS questions, coalesce(fb.ups, 0) AS ups, coalesce(fb.downs, 0) AS downs,
                 coalesce(m.errors, 0) AS errors, coalesce(m.tokens, 0) AS tokens,
                 coalesce(m.blocked, 0) AS blocked, coalesce(m.blocked_categories, '{}') AS "blockedCategories"
          FROM conversations c
          JOIN users u ON u.id = c.user_id
          LEFT JOIN m ON m.conversation_id = c.id
          LEFT JOIN fb ON fb.conversation_id = c.id
          WHERE ${sql.join(conds, sql` AND `)}
        )
        SELECT *, count(*) OVER ()::int AS total, coalesce(sum(questions) OVER (), 0)::int AS "sumQ",
               coalesce(sum(ups) OVER (), 0)::int AS "sumUps", coalesce(sum(downs) OVER (), 0)::int AS "sumDowns",
               coalesce(sum(tokens) OVER (), 0)::int AS "sumTokens"
        FROM rows ${fbFilter} ORDER BY "updatedAt" DESC, id LIMIT ${limit} OFFSET ${offset}`,
  );
  const first = raw[0];
  const totals = { chats: first?.total ?? 0, questions: first?.sumQ ?? 0, ups: first?.sumUps ?? 0, downs: first?.sumDowns ?? 0, tokens: first?.sumTokens ?? 0 };
  return { rows: raw.map(({ total: _t, sumQ: _q, sumUps: _u, sumDowns: _d, sumTokens: _k, ...row }) => row), totals };
}

/** Full transcript for the admin detail view: any conversation, deleted ones included. */
export async function adminLoadConversation(db: DB, id: string) {
  if (!isUuid(id)) return null;
  const [c] = await db
    .select({ conversation: conversations, username: users.username, displayName: users.displayName })
    .from(conversations)
    .innerJoin(users, eq(users.id, conversations.userId))
    .where(eq(conversations.id, id));
  if (!c) return null;
  const msgs = await db.select().from(chatMessages).where(eq(chatMessages.conversationId, id)).orderBy(asc(chatMessages.id));
  const ids = msgs.map((m) => m.id);
  const tools = ids.length ? await db.select().from(chatToolCalls).where(inArray(chatToolCalls.messageId, ids)).orderBy(asc(chatToolCalls.id)) : [];
  const fb = ids.length
    ? await db
        .select({ messageId: chatFeedback.messageId, value: chatFeedback.value, comment: chatFeedback.comment, username: users.username })
        .from(chatFeedback)
        .innerJoin(users, eq(users.id, chatFeedback.userId))
        .where(inArray(chatFeedback.messageId, ids))
    : [];
  return { ...c, messages: msgs, tools, feedback: fb };
}

export function isUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}
