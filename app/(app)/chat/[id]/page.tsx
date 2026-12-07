import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatApp } from "@/components/chat/ChatApp";
import { FlashcardWidget } from "@/components/deck/FlashcardWidget";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/db/client";
import { todayStr } from "@/lib/dates";
import { getOrCreateDeck } from "@/lib/deck";
import { loadChatPage } from "../data";

export const metadata: Metadata = { title: "Chat" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireUser();
  const { id } = await params;
  const { found, ...data } = await loadChatPage(session, id);
  if (!found) notFound(); // someone else's or deleted conversation looks exactly like a missing one

  // Customers are chat-only: no flashcard deck or widget.
  let flashcardWidget: React.ReactNode = null;
  if (!data.isCustomer) {
    const db = await getDb();
    const deck = await getOrCreateDeck(db, session.user, todayStr(), session.sessionId);
    const completed = deck.cards.filter((c) => deck.answered.includes(c.v)).length;
    flashcardWidget = <FlashcardWidget completed={completed} total={deck.cards.length} />;
  }

  return (
    <ChatApp key={id} {...data} flashcardWidget={flashcardWidget} />
  );
}
