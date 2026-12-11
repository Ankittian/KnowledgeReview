import { z } from "zod";
import { getDb } from "@/db/client";
import { logEvent } from "@/lib/events";
import { json } from "@/lib/request";
import { chatCaller, readJson } from "@/lib/chat/http";
import { stopConversation } from "@/lib/chat/live";
import { softDeleteConversationsBefore } from "@/lib/chat/service";

const clearSchema = z.object({ olderThanDays: z.number().int().min(1).max(3650).nullable() });

/** Clear the caller's chat history: chats not used for `olderThanDays` days, or all of them when null. Soft delete, as for one chat. */
export async function DELETE(req: Request) {
  const caller = await chatCaller(req, { mutating: true });
  if (caller instanceof Response) return caller;
  const parsed = clearSchema.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Choose which chats to delete." }, 400);
  const { olderThanDays } = parsed.data;
  const before = olderThanDays ? new Date(Date.now() - olderThanDays * 86_400_000) : null;
  const db = await getDb();
  const ids = await softDeleteConversationsBefore(db, caller.session.user.id, before);
  ids.forEach(stopConversation);
  if (ids.length) {
    await logEvent(db, { userId: caller.session.user.id, type: "chat_history_cleared", payload: { olderThanDays, count: ids.length }, ...caller.meta });
  }
  return json({ ok: true, deleted: ids });
}
