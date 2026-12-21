import { getDb } from "@/db/client";
import type { Session } from "@/lib/auth/session";
import { getAnswerRole, getOwnConversation, kbReadOnly, loadMessages } from "@/lib/chat/service";
import { ticketFields } from "@/lib/support/context";
import { FI_ATTACH_HOST } from "@/lib/support/ticket";
import type { TicketView } from "@/components/support/TicketCard";
import type { Msg } from "@/components/chat/ChatApp";

/** Everything the chat page needs, always scoped to the signed-in user's own conversations. */
export async function loadChatPage(session: Session, conversationId: string | null) {
  const db = await getDb();
  const userId = session.user.id;
  const isAdmin = session.user.role === "admin";
  const isCustomer = session.user.role === "customer";
  const [myRole, conv] = await Promise.all([
    getAnswerRole(db, userId),
    conversationId ? getOwnConversation(db, userId, conversationId) : Promise.resolve(null),
  ]);
  const readOnly = conv ? await kbReadOnly(db, conv) : null;
  const messages: Msg[] = conv ? (await loadMessages(db, conv.id, userId)).map(({ createdAt: _c, ...m }) => m) : [];
  // Support Assistant chat: the ticket card shows the same masked fields the model sees. Only portal-host links are offered.
  const ticket: TicketView | null =
    conv?.ticketNo && conv.ticketContext
      ? {
          no: conv.ticketNo,
          fields: ticketFields(conv.ticketContext),
          files: (conv.ticketFiles ?? [])
            .filter((f) => f.url.startsWith(`https://${FI_ATTACH_HOST}/`))
            .map((f) => ({ name: f.name, url: f.url, size: f.size ?? null, image: /\.(png|jpe?g|gif|webp)$/i.test(f.name) })),
        }
      : null;
  return {
    ticket,
    active: conv ? { id: conv.id, title: conv.title, roleUsed: conv.roleUsed, kbSource: conv.kbSource, ticketNo: conv.ticketNo, readOnly } : null,
    messages,
    isAdmin,
    myRole,
    isCustomer,
    found: !conversationId || !!conv,
  };
}
