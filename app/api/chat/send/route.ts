import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { conversations } from "@/db/schema";
import { logEvent } from "@/lib/events";
import { json } from "@/lib/request";
import { ANSWER_ROLES, chatConfig, DEFAULT_KB_SOURCE, KB_SOURCES } from "@/lib/chat/config";
import { chatCaller, kbForbidden, kbReadOnlyResponse, readJson, type ChatCaller } from "@/lib/chat/http";
import { hasActiveRunForConversation, releaseUser, reserveUser, startAnswer } from "@/lib/chat/live";
import { titleFrom } from "@/lib/chat/prompts";
import { canUseKgNew, createConversation, getAnswerRole, getOwnConversation, insertMessage, kbReadOnly, questionsToday, type Conversation } from "@/lib/chat/service";

const bodySchema = z.object({
  conversationId: z.uuid().optional().nullable(),
  /** Admins only, and only when starting a new conversation (REQ-CHAT-05). */
  role: z.enum(ANSWER_ROLES).optional().nullable(),
  /** Knowledge base for a NEW conversation only; ignored for an existing one (D1, D18). Default SpectrumERP. */
  kbSource: z.enum(KB_SOURCES).optional().nullable(),
  text: z.string(),
});

/** Ask a question: creates the conversation if needed, saves the question and starts the answer. */
export async function POST(req: Request) {
  const caller = await chatCaller(req, { mutating: true });
  if (caller instanceof Response) return caller;
  const cfg = chatConfig();
  if (!cfg.enabled) return json({ error: "The assistant is switched off." }, 503);

  const parsed = bodySchema.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Invalid request" }, 400);
  const text = parsed.data.text.trim();
  if (!text) return json({ error: "Type a question first." }, 400);
  if (text.length > cfg.maxQuestionChars) return json({ error: `Questions can be at most ${cfg.maxQuestionChars} characters.` }, 400);

  const db = await getDb();
  const { user } = caller.session;

  // KB permission is checked before anything is reserved or saved (D2, D17, D19).
  let existing: Conversation | null = null;
  if (parsed.data.conversationId) {
    existing = await getOwnConversation(db, user.id, parsed.data.conversationId);
    if (!existing) return json({ error: "Conversation not found" }, 404);
    const readOnly = await kbReadOnly(db, existing, caller.isAdmin);
    if (readOnly) return kbReadOnlyResponse(readOnly);
  } else if ((caller.isCustomer || parsed.data.kbSource === "spectrumerp_new") && !(await canUseKgNew(db, user.id, caller.isAdmin))) {
    return kbForbidden();
  }

  // One answer at a time per user keeps the shared queue fair.
  if (!reserveUser(user.id)) return json({ error: "Please wait for your current answer to finish, or stop it." }, 409);
  try {
    return await send(db, caller, parsed.data, text, existing);
  } finally {
    releaseUser(user.id);
  }
}

async function send(db: Awaited<ReturnType<typeof getDb>>, caller: ChatCaller, data: z.infer<typeof bodySchema>, text: string, existing: Conversation | null) {
  const cfg = chatConfig();
  const { user } = caller.session;
  const asked = await questionsToday(db, user.id);
  if (asked >= cfg.dailyLimit) {
    return json({ error: `You have reached today's limit of ${cfg.dailyLimit} questions. It resets at midnight.`, code: "daily_limit" }, 429);
  }

  let conv: Conversation;
  if (existing) {
    conv = existing;
    if (hasActiveRunForConversation(conv.id)) return json({ error: "An answer is still being written in this chat." }, 409);
  } else {
    // General users always get their assigned role; admins pick one per conversation (REQ-ROLE-04). The KB is chosen
    // by admins and approved users alike (D18) and fixed for the conversation (D1).
    const role = caller.isAdmin ? (data.role ?? (await getAnswerRole(db, user.id))) : await getAnswerRole(db, user.id);
    // Customers are always on the new KB, whatever the client asked for.
    const kbSource = caller.isCustomer ? "spectrumerp_new" : (data.kbSource ?? DEFAULT_KB_SOURCE);
    conv = await createConversation(db, user.id, titleFrom(text), role, kbSource, caller.isCustomer);
  }

  const question = await insertMessage(db, { conversationId: conv.id, sender: "user", content: text });
  const answer = await insertMessage(db, { conversationId: conv.id, sender: "assistant", replyToId: question.id, status: "streaming" });
  await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, conv.id));
  await logEvent(db, {
    userId: user.id,
    type: "chat_prompt",
    payload: { conversationId: conv.id, messageId: question.id, role: conv.roleUsed, kbSource: conv.kbSource, text, newConversation: !data.conversationId },
    ...caller.meta,
  });

  startAnswer({
    db,
    conversationId: conv.id,
    claudeSessionId: conv.claudeSessionId,
    role: conv.roleUsed,
    kbSource: conv.kbSource,
    user: { id: user.id, username: user.username },
    isAdmin: caller.isAdmin,
    isCustomer: conv.asCustomer, // fixed when the chat was opened, not the user's current role
    userMessageId: question.id,
    assistantMessageId: answer.id,
    question: text,
    meta: caller.meta,
  });

  return json({
    conversation: { id: conv.id, title: conv.title, roleUsed: conv.roleUsed, kbSource: conv.kbSource },
    userMessage: { id: question.id, createdAt: question.createdAt.toISOString() },
    assistantMessageId: answer.id,
    remainingToday: Math.max(0, cfg.dailyLimit - asked - 1),
  });
}
