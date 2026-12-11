import type { Metadata } from "next";
import { APP_TZ } from "@/lib/dates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bot, ChevronRight, Clock, ShieldAlert, ThumbsDown, ThumbsUp, User, Wrench } from "lucide-react";
import { getDb } from "@/db/client";
import { Markdown } from "@/components/chat/Markdown";
import { Tag, surface } from "@/components/admin/bits";
import { CopyButton } from "@/components/admin/CopyButton";
import { DeleteChatButton } from "@/components/admin/DeleteChatButton";
import { FadeIn, Stagger, StaggerItem } from "@/components/common/motion";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { requireRole } from "@/lib/auth/session";
import { chatErrorText } from "@/lib/chat/errors";
import { tokenRoleFor } from "@/lib/chat/config";
import { adminLoadConversation } from "@/lib/chat/service";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Chat transcript" };

const fmt = (d: Date | null) => (d ? new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "medium", timeZone: APP_TZ }) : "–");

/** Read-only transcript for admins, with tool calls (denied ones included), tokens and timings. */
export default async function AdminChatPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["admin"]);
  const data = await adminLoadConversation(await getDb(), (await params).id);
  if (!data) notFound();
  const { conversation: c, messages, tools, feedback } = data;
  /** Question id -> category of the classifier refusal that answered it. */
  const blockedQuestion = new Map(messages.filter((m) => m.blockedCategory && m.replyToId != null).map((m) => [m.replyToId!, m.blockedCategory!]));
  const blockedCount = messages.filter((m) => m.blockedCategory).length;
  const label = (cat: string) => cat.replace(/_/g, " ");

  return (
    <div className="space-y-5">
      <Link href="/admin/chats" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" /> All chats
      </Link>
      <FadeIn>
        <div className={cn(surface, "p-5")}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight">{c.title}</h2>
            <Tag tone="outline" className="capitalize">
              {c.asCustomer ? "customer" : c.roleUsed} style
            </Tag>
            <Tag tone="outline" className="capitalize" title="The knowledge base picks its answer voice from the token role it is given">
              {c.asCustomer ? "customer (customer token)" : `${c.roleUsed} (${tokenRoleFor(c.roleUsed)} token)`}
            </Tag>
            {c.deletedAt && <Tag tone="destructive">deleted by user {fmt(c.deletedAt)}</Tag>}
            {blockedCount > 0 && (
              <Tag tone="destructive" title="Answers refused by the intent classifier">
                <ShieldAlert className="mr-1 inline size-3" />
                {blockedCount} blocked
              </Tag>
            )}
            <div className="ml-auto">
              <DeleteChatButton id={c.id} title={c.title} owner={data.displayName} goTo="/admin/chats" />
            </div>
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {data.displayName} ({data.username}) · started {fmt(c.createdAt)}
          </p>
          <p className="mt-1 font-mono text-xs text-muted-foreground">Claude session: {c.claudeSessionId ?? "–"}</p>
        </div>
      </FadeIn>

      <Stagger as="ol" className="space-y-4">
        {messages.map((m) => {
          const mt = tools.filter((t) => t.messageId === m.id);
          const fb = feedback.filter((f) => f.messageId === m.id);
          const isUser = m.sender === "user";
          const denied = mt.filter((t) => !t.allowed).length;
          return (
            <StaggerItem as="li" key={m.id} className={cn("flex gap-3", isUser && "flex-row-reverse")}>
              <span
                className={cn(
                  "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5",
                  isUser ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground ring-1 ring-foreground/[0.07]",
                )}
                aria-hidden
              >
                {isUser ? <User /> : <Bot />}
              </span>
              <div className={cn("min-w-0", isUser ? "max-w-[85%]" : "flex-1")}>
                <div className={cn("mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground", isUser && "justify-end")}>
                  <span className="font-medium text-foreground">{isUser ? "Question" : "Answer"}</span>
                  {isUser && blockedQuestion.has(m.id) && (
                    <Tag tone="destructive" title="This question was refused by the intent classifier">
                      <ShieldAlert className="mr-1 inline size-3" />
                      blocked: {label(blockedQuestion.get(m.id)!)}
                    </Tag>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3" /> {fmt(m.createdAt)}
                  </span>
                  {isUser && m.content && <CopyButton text={m.content} label="Copy query" />}
                  {!isUser && (
                    <>
                      <Tag tone={m.status === "ok" ? "success" : m.status === "error" ? "destructive" : "neutral"}>{m.status}</Tag>
                      {m.blockedCategory && (
                        <Tag tone="destructive" title="Refused by the intent classifier">
                          <ShieldAlert className="mr-1 inline size-3" />
                          blocked: {label(m.blockedCategory)}
                        </Tag>
                      )}
                      {m.durationMs != null && <span className="font-mono tabular-nums">{(m.durationMs / 1000).toFixed(1)} s</span>}
                      {m.tokensIn != null && (
                        <span className="font-mono tabular-nums">
                          {m.tokensIn.toLocaleString()} in / {(m.tokensOut ?? 0).toLocaleString()} out tokens
                        </span>
                      )}
                      {m.numTurns != null && <span className="tabular-nums">{m.numTurns} turns</span>}
                      {m.model && <span className="font-mono">{m.model}</span>}
                    </>
                  )}
                </div>

                {isUser ? (
                  <div
                    className={cn(
                      "rounded-2xl rounded-tr-md bg-primary px-4 py-2.5 text-[15px] whitespace-pre-wrap text-primary-foreground",
                      blockedQuestion.has(m.id) && "ring-2 ring-destructive ring-offset-2 ring-offset-background",
                    )}
                  >
                    {m.content}
                  </div>
                ) : (
                  <div className={cn(surface, "p-4", m.blockedCategory && "border-l-4 border-l-destructive bg-destructive/5")}>
                    {m.content ? <Markdown text={m.content} /> : <p className="text-sm text-muted-foreground">(no text)</p>}
                    {m.status === "error" && <p className="mt-3 rounded-lg bg-warning/12 px-3 py-2 text-sm text-warning">{chatErrorText(m.errorCode)}</p>}

                    {mt.length > 0 && (
                      <Collapsible className="mt-3 rounded-lg border bg-muted/40">
                        <CollapsibleTrigger className="group flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium">
                          <ChevronRight className="size-4 text-muted-foreground transition-transform duration-200 group-data-[panel-open]:rotate-90" />
                          <Wrench className="size-3.5 text-muted-foreground" />
                          {mt.length} tool call{mt.length === 1 ? "" : "s"}
                          {denied > 0 && <Tag tone="destructive">{denied} denied</Tag>}
                        </CollapsibleTrigger>
                        <CollapsibleContent className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-[ending-style]:h-0 data-[starting-style]:h-0">
                          <ul className="space-y-2 border-t px-3 py-2.5">
                            {mt.map((t) => (
                              <li key={t.id} className="font-mono text-xs">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {t.allowed ? null : <ShieldAlert className="size-3.5 text-destructive" />}
                                  <span className={cn("font-semibold", !t.allowed && "text-destructive")}>{t.toolName}</span>
                                  {t.durationMs != null && <span className="text-muted-foreground">· {t.durationMs} ms</span>}
                                  {t.isError && <span className="text-warning">· error</span>}
                                </div>
                                <pre className="mt-1 overflow-x-auto rounded-md bg-background px-2 py-1.5 whitespace-pre-wrap text-muted-foreground ring-1 ring-foreground/[0.06]">
                                  {JSON.stringify(t.arguments)}
                                </pre>
                              </li>
                            ))}
                          </ul>
                        </CollapsibleContent>
                      </Collapsible>
                    )}

                    {fb.length > 0 && (
                      <div className="mt-3 space-y-1.5 border-t pt-3">
                        {fb.map((f, i) => (
                          <p key={i} className="flex items-center gap-1.5 text-sm">
                            {f.value === "up" ? <ThumbsUp className="size-4 text-success" /> : <ThumbsDown className="size-4 text-destructive" />}
                            <span className="text-muted-foreground">{f.username}</span>
                            {f.comment && <span>“{f.comment}”</span>}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </StaggerItem>
          );
        })}
      </Stagger>
    </div>
  );
}
