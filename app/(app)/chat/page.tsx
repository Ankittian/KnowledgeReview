import type { Metadata } from "next";
import { ChatApp } from "@/components/chat/ChatApp";
import { FlashcardWidget } from "@/components/deck/FlashcardWidget";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/db/client";
import { todayStr } from "@/lib/dates";
import { getOrCreateDeck } from "@/lib/deck";
import { loadChatPage } from "./data";

export const metadata: Metadata = { title: "Chat" };

export default async function ChatPage() {
  const session = await requireUser();
  const { found: _f, ...data } = await loadChatPage(session, null);
  // Customers are chat-only: no flashcard deck or widget.
  let flashcardWidget: React.ReactNode = null;
  if (!data.isCustomer) {
    const db = await getDb();
    const deck = await getOrCreateDeck(db, session.user, todayStr(), session.sessionId);
    const completed = deck.cards.filter((c) => deck.answered.includes(c.v)).length;
    flashcardWidget = <FlashcardWidget completed={completed} total={deck.cards.length} />;
  }

  return (
    <ChatApp key="new" {...data} flashcardWidget={flashcardWidget} />
  );
}
