import type { Conversation } from "@/lib/chat/service";

/** The ticket pinned to a Support Assistant conversation, in the shape `startAnswer` takes; undefined for a normal chat. */
export const supportOf = (c: Pick<Conversation, "ticketContext" | "ticketFiles">) =>
  c.ticketContext ? { context: c.ticketContext, files: c.ticketFiles ?? [] } : undefined;
