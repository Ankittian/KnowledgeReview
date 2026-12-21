import { z } from "zod";
import { getDb } from "@/db/client";
import { conversations } from "@/db/schema";
import { logEvent } from "@/lib/events";
import { json } from "@/lib/request";
import { chatConfig, DEFAULT_KB_SOURCE, kgNewConfigured } from "@/lib/chat/config";
import { chatCaller, kbReadOnlyResponse, readJson } from "@/lib/chat/http";
import { releaseUser, reserveUser, startAnswer } from "@/lib/chat/live";
import { SUPPORT_FIRST_QUESTION } from "@/lib/chat/prompts";
import { getAnswerRole, insertMessage, questionsToday } from "@/lib/chat/service";
import { buildContext, ticketTitle } from "@/lib/support/context";
import { filesOf, getTicket, isDocNo, TicketError } from "@/lib/support/ticket";

const bodySchema = z.object({ docNo: z.string(), role: z.enum(["technical", "functional", "product"]).optional().nullable() });

const STATUS: Record<TicketError["code"], number> = { not_configured: 503, not_found: 404, ambiguous: 409, login_failed: 502, portal_error: 502 };

/**
 * Support Assistant: open a chat about one ticket. Fetches the ticket from the support portal with the shared service
 * account, pins the cleaned text to a new conversation and starts the first answer. Customers cannot use it.
 */
export async function POST(req: Request) {
  const caller = await chatCaller(req, { mutating: true });
  if (caller instanceof Response) return caller;
  if (caller.isCustomer) return json({ error: "The support assistant is not available for this account." }, 403);
  const cfg = chatConfig();
  if (!cfg.enabled) return json({ error: "The assistant is switched off." }, 503);

  const parsed = bodySchema.safeParse(await readJson(req));
  const docNo = parsed.success ? parsed.data.docNo.trim() : "";
  if (!isDocNo(docNo)) return json({ error: "Enter the ticket's document number (digits only), for example 211226001." }, 400);
  if (!kgNewConfigured()) return kbReadOnlyResponse("unconfigured");

  const db = await getDb();
  const { user } = caller.session;
  if (!reserveUser(user.id)) return json({ error: "Please wait for your current answer to finish, or stop it." }, 409);
  try {
    const asked = await questionsToday(db, user.id);
    if (asked >= cfg.dailyLimit) {
      return json({ error: `You have reached today's limit of ${cfg.dailyLimit} questions. It resets at midnight.`, code: "daily_limit" }, 429);
    }

    let ticket;
    try {
      ticket = await getTicket(docNo);
    } catch (e) {
      if (e instanceof TicketError) {
        console.error("[support] ticket fetch failed", e.code);
        return json({ error: e.message, code: e.code }, STATUS[e.code]);
      }
      console.error("[support] ticket fetch crashed", e);
      return json({ error: "Could not load the ticket. Try again." }, 502);
    }

    const context = buildContext(ticket);
    const files = filesOf(ticket);
    // Same rule as normal chat: general users answer in their assigned style, admins may pick.
    const role = caller.isAdmin ? (parsed.data?.role ?? (await getAnswerRole(db, user.id))) : await getAnswerRole(db, user.id);
    const [conv] = await db
      .insert(conversations)
      .values({ userId: user.id, title: ticketTitle(ticket, docNo), roleUsed: role, kbSource: DEFAULT_KB_SOURCE, ticketNo: docNo, ticketContext: context, ticketFiles: files })
      .returning();

    const question = await insertMessage(db, { conversationId: conv.id, sender: "user", content: SUPPORT_FIRST_QUESTION });
    const answer = await insertMessage(db, { conversationId: conv.id, sender: "assistant", replyToId: question.id, status: "streaming" });
    // The question text is not the ticket: the audit entry records which ticket the user opened instead.
    await logEvent(db, {
      userId: user.id,
      type: "chat_prompt",
      payload: { conversationId: conv.id, messageId: question.id, role, kbSource: conv.kbSource, text: SUPPORT_FIRST_QUESTION, ticketNo: docNo, newConversation: true },
      ...caller.meta,
    });
    startAnswer({
      db,
      conversationId: conv.id,
      claudeSessionId: null,
      role,
      kbSource: conv.kbSource,
      user: { id: user.id, username: user.username },
      isAdmin: caller.isAdmin,
      userMessageId: question.id,
      assistantMessageId: answer.id,
      question: SUPPORT_FIRST_QUESTION,
      support: { context, files },
      meta: caller.meta,
    });
    return json({ conversationId: conv.id });
  } finally {
    releaseUser(user.id);
  }
}
