"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ChevronRight, Flame, Layers } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface FlashcardWidgetProps {
  /** Number of cards remaining in today's deck */
  remaining: number;
  /** Total cards in today's deck */
  total: number;
  /** Current streak */
  streak: number;
  /** Preview of the first unanswered card front text, if any */
  nextCardFront?: string | null;
}

export function FlashcardWidget({ remaining, total, streak, nextCardFront }: FlashcardWidgetProps) {
  // starts as the small pill; expanding floats the panel over the page and never moves the chat
  const [collapsed, setCollapsed] = useState(true);

  const done = total - remaining;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const allDone = remaining === 0;
  const circ = 87.96; // circumference of r=14 circle

  return (
    <aside aria-label="Flashcards" className="relative my-1 w-11 shrink-0 sm:mt-3 sm:w-12 xl:mt-4 xl:w-14">
      {/* Keep a fixed-width slot so expansion can overlay chat without moving it. */}
      <div className="pointer-events-none absolute inset-y-0 right-0 z-30 flex items-start justify-end">
        <AnimatePresence mode="wait" initial={false}>
          {collapsed ? (
            /* ── Collapsed: icon pill ── */
            <motion.div
              key="collapsed"
              initial={{ opacity: 0, scale: 0.85, x: 16 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.85, x: 16 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="pointer-events-auto flex max-h-full w-11 flex-col items-center gap-2 overflow-y-auto rounded-xl bg-card shadow-card ring-1 ring-foreground/[0.07] sm:w-12 sm:p-0.5 xl:w-14 xl:rounded-2xl xl:p-2"
            >
              {/* Expand */}
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      onClick={() => setCollapsed(false)}
                      className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors hover:bg-primary/20 xl:size-9"
                      aria-label="Expand flashcard widget"
                    />
                  }
                >
                  <Layers className="size-4" />
                </TooltipTrigger>
                <TooltipContent side="left" className="text-xs">
                  Today's Flashcards
                </TooltipContent>
              </Tooltip>

              {/* Progress ring */}
              {total > 0 && (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <div
                        className="relative hidden size-9 shrink-0 cursor-default items-center justify-center sm:flex [@media(max-height:450px)]:hidden"
                        aria-label={`${done} of ${total} cards done`}
                      />
                    }
                  >
                    <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90 size-9">
                      <circle cx="18" cy="18" r="14" fill="none" strokeWidth="3.5" className="stroke-muted" />
                      <motion.circle
                        cx="18"
                        cy="18"
                        r="14"
                        fill="none"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        className="stroke-primary"
                        strokeDasharray={circ}
                        initial={false}
                        animate={{ strokeDashoffset: circ * (1 - pct / 100) }}
                        transition={{ type: "spring", stiffness: 120, damping: 20 }}
                      />
                    </svg>
                    <span className="relative text-[9px] font-bold tabular-nums text-primary">{pct}%</span>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="text-xs">
                    {done}/{total} cards done
                  </TooltipContent>
                </Tooltip>
              )}

              {/* Streak */}
              <Tooltip>
                <TooltipTrigger
                  render={
                    <div
                      className="hidden size-9 shrink-0 cursor-default flex-col items-center justify-center gap-0.5 xl:flex [@media(max-height:450px)]:hidden"
                      aria-label={`${streak}-day streak`}
                    />
                  }
                >
                  <Flame className="size-4 text-warning" />
                  <span className="text-[10px] font-bold tabular-nums">{streak}</span>
                </TooltipTrigger>
                <TooltipContent side="left" className="text-xs">
                  {streak}-day streak
                </TooltipContent>
              </Tooltip>

              {/* Go to flashcards */}
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Link
                      href="/today"
                      className="hidden size-9 shrink-0 items-center justify-center rounded-xl border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-foreground xl:flex [@media(max-height:450px)]:hidden"
                      aria-label="Go to flashcards"
                    />
                  }
                >
                  <ArrowRight className="size-4" />
                </TooltipTrigger>
                <TooltipContent side="left" className="text-xs">
                  {allDone ? "Review deck" : `${remaining} card${remaining === 1 ? "" : "s"} left`}
                </TooltipContent>
              </Tooltip>
            </motion.div>
          ) : (
            /* ── Expanded: full panel ── */
            <motion.div
              key="expanded"
              initial={{ opacity: 0, scale: 0.95, x: 16 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.95, x: 16 }}
              transition={{ type: "spring", stiffness: 340, damping: 30 }}
              className="pointer-events-auto max-h-full w-[min(14rem,calc(100vw-1rem))] shrink-0 overflow-y-auto overscroll-contain rounded-2xl border bg-card shadow-card ring-1 ring-foreground/[0.07] sm:w-60 xl:w-64"
            >
              {/* Header */}
              <div className="sticky top-0 flex items-center gap-2 border-b bg-card px-3 py-2 xl:px-3.5 xl:py-2.5">
                <Layers className="size-4 text-primary" />
                <span className="flex-1 text-sm font-semibold">Today's Flashcards</span>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        onClick={() => setCollapsed(true)}
                        className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        aria-label="Collapse flashcard widget"
                      />
                    }
                  >
                    <ChevronRight className="size-3.5" />
                  </TooltipTrigger>
                  <TooltipContent className="text-xs">Collapse</TooltipContent>
                </Tooltip>
              </div>

              <div className="space-y-2 p-3 xl:space-y-3 xl:p-3.5">
                {/* Progress bar */}
                {total > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        {done} of {total} done
                      </span>
                      <span className="font-mono tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <motion.div
                        className="h-full rounded-full bg-primary"
                        initial={false}
                        animate={{ width: `${pct}%` }}
                        transition={{ type: "spring", stiffness: 120, damping: 20 }}
                      />
                    </div>
                  </div>
                )}

                {/* Streak */}
                <div className="flex items-center gap-1.5 text-sm">
                  <Flame className="size-4 text-warning" />
                  <span className="font-semibold tabular-nums">{streak}</span>
                  <span className="text-xs text-muted-foreground">day streak</span>
                </div>

                {/* Next card preview */}
                {!allDone && nextCardFront ? (
                  <div className="rounded-xl border bg-background px-3 py-2.5 text-sm shadow-sm ring-1 ring-foreground/[0.05]">
                    <p className="mb-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Next card</p>
                    <p className="line-clamp-3 leading-snug font-medium">{nextCardFront}</p>
                  </div>
                ) : allDone ? (
                  <div className="rounded-xl border border-success/30 bg-success/8 px-3 py-2.5 text-sm text-success">
                    ✓ All cards done for today!
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed px-3 py-2.5 text-xs text-muted-foreground">No cards available yet.</div>
                )}

                {/* CTA */}
                <Link href="/today" className={cn(buttonVariants({ size: "sm", variant: allDone ? "outline" : "default" }), "w-full")}>
                  <Layers className="size-3.5" />
                  {allDone ? "Review deck" : remaining > 0 ? `${remaining} card${remaining === 1 ? "" : "s"} left` : "Go to flashcards"}
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </aside>
  );
}
