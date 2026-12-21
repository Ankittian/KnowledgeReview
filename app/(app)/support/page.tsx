import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { LifeBuoy } from "lucide-react";
import { getDb } from "@/db/client";
import { conversations } from "@/db/schema";
import { requireMember } from "@/lib/auth/session";
import { PageHeader } from "@/components/common/PageHeader";
import { TicketForm } from "@/components/support/TicketForm";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Support Assistant" };

export default async function SupportPage() {
  const { user } = await requireMember(); // customers are sent back to the chat
  const db = await getDb();
  const recent = await db
    .select({ id: conversations.id, title: conversations.title, ticketNo: conversations.ticketNo, updatedAt: conversations.updatedAt })
    .from(conversations)
    .where(and(eq(conversations.userId, user.id), isNotNull(conversations.ticketNo), isNull(conversations.deletedAt)))
    .orderBy(desc(conversations.updatedAt))
    .limit(8);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-8">
      <PageHeader
        eyebrow="Support"
        title="Support Assistant"
        description="Enter a ticket's document number. The assistant reads the ticket and its screenshots, answers it from the knowledge base, and you can keep asking for details."
      />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <LifeBuoy className="size-4 text-muted-foreground" aria-hidden /> Open a ticket
          </CardTitle>
          <CardDescription>The yearly document number shown in the support portal, digits only. The first answer counts as one question toward your daily limit.</CardDescription>
        </CardHeader>
        <CardContent>
          <TicketForm />
        </CardContent>
      </Card>

      {recent.length > 0 && (
        <section aria-labelledby="recent-tickets" className="space-y-2">
          <h2 id="recent-tickets" className="text-sm font-medium text-muted-foreground">
            Recent tickets
          </h2>
          <ul className="divide-y rounded-xl border bg-card">
            {recent.map((c) => (
              <li key={c.id}>
                <Link href={`/chat/${c.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted/50">
                  <span className="min-w-0 truncate">{c.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{c.updatedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
