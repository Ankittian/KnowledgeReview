"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { ArrowRight, BarChart3, ChevronLeft, ChevronRight, CloudOff, Flame, Inbox, Search } from "lucide-react";
import type { ClientCard, DeckAnswer } from "@/lib/deck";
import { deviceInfo, enqueue, onPendingChange, startOutbox, trackEvent, uid } from "@/lib/client/outbox";
import { AnimatedNumber } from "@/components/common/AnimatedNumber";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { FeedbackSheet, type FeedbackValue } from "./FeedbackSheet";
import { READ_LOCK_ENABLED } from "@/lib/cards/spec";
import { useAnswerReadTime } from "@/hooks/use-answer-read-time";
import { StatementActions, StatementCard, type StatementAnswer } from "./StatementCard";
import styles from "./DeckClient.module.css";

interface Props {
  deckId: number | null;
  date: string;
  dateLabel: string;
  cards: ClientCard[];
  answered: number[];
  /** the latest answer to each answered card (version id): shown on the card and open to change */
  answers: Record<number, DeckAnswer>;
  /** answers given today across all sign-ins (including this deck's) */
  answeredTodayTotal: number;
  dailyLimit: number;
  streak: number;
  answeredToday: boolean;
}

export function DeckClient({ deckId, date, dateLabel, cards, answered: initialAnswered, answers: initialAnswers, answeredTodayTotal, dailyLimit, streak, answeredToday }: Props) {
  const [answers, setAnswers] = useState<Record<number, StatementAnswer>>(() => ({ ...initialAnswers }));
  // the deck is a row of cards you move along; it opens on the first card that has no answer yet
  const [index, setIndex] = useState(() => Math.max(0, cards.findIndex((c) => !initialAnswers[c.v])));
  // cards whose description side is showing (answered cards always are)
  const [flipped, setFlipped] = useState<Set<number>>(() => new Set(initialAnswered));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pending, setPending] = useState(0);
  const [slowSave, setSlowSave] = useState(false);
  const [online, setOnline] = useState(true);
  const [reviewingCompleted, setReviewingCompleted] = useState(false);

  const current = cards[index] as ClientCard | undefined;
  const answeredCount = cards.filter((c) => answers[c.v]).length;
  const allDone = cards.length > 0 && answeredCount === cards.length;
  const showSummary = allDone && !reviewingCompleted;
  /** the open card already has an answer: it is being looked at again or changed, so there is no read timer */
  const editing = !!current && !!answers[current.v];
  const revealed = useCallback((c: ClientCard) => flipped.has(c.v) || !!answers[c.v], [flipped, answers]);
  // progress counts the whole day: answers from earlier sign-ins + this sign-in's set
  const earlier = Math.max(0, answeredTodayTotal - initialAnswered.length);
  const dayDone = earlier + answeredCount;
  const dayTotal = earlier + cards.length;
  const limitReached = dayTotal >= dailyLimit;
  const stats = useMemo(() => {
    const given = cards.map((c) => answers[c.v]).filter(Boolean);
    return { knew: given.filter((a) => a !== "new").length, missed: given.filter((a) => a === "new").length, flagged: given.filter((a) => a === "incorrect").length };
  }, [cards, answers]);

  // Per-card timestamps are retained while moving through the deck.
  const shownAt = useRef(new Map<number, string>());
  const flippedAt = useRef(new Map<number, string>());
  const [showingQuestion, setShowingQuestion] = useState(false);
  const activeMs = useAnswerReadTime(current?.v, !!current && flipped.has(current.v) && !editing && !showingQuestion);
  const remainingMs = current && !editing && READ_LOCK_ENABLED ? Math.max(0, current.minRead * 1000 - activeMs) : 0;
  const startedRef = useRef(false);
  const shownTracked = useRef(new Set<number>());
  const summaryRef = useRef(false);

  useEffect(() => {
    startOutbox();
    const off = onPendingChange(setPending);
    const upd = () => setOnline(navigator.onLine);
    upd();
    window.addEventListener("online", upd);
    window.addEventListener("offline", upd);
    return () => {
      off();
      window.removeEventListener("online", upd);
      window.removeEventListener("offline", upd);
    };
  }, []);

  // only surface "Saving" when the outbox stays non-empty (slow / flaky network), not on every quick flush
  useEffect(() => {
    if (pending === 0) {
      setSlowSave(false);
      return;
    }
    const t = setTimeout(() => setSlowSave(true), 1500);
    return () => clearTimeout(t);
  }, [pending]);

  // a card comes to the front
  useEffect(() => {
    if (!current) return;
    if (!shownAt.current.has(current.v)) shownAt.current.set(current.v, new Date().toISOString());
    setShowingQuestion(false);
    if (!startedRef.current && answeredCount === 0)
      trackEvent("deck_started", null, { size: cards.length, deck_id: deckId, deck_date: date, answered_earlier_today: earlier, daily_limit: dailyLimit });
    startedRef.current = true;
    if (!shownTracked.current.has(current.v)) {
      shownTracked.current.add(current.v);
      trackEvent("card_shown", current.v, { position: index + 1, of: cards.length, deck_id: deckId, revisit: !!answers[current.v] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.v]);

  useEffect(() => {
    if (allDone && !summaryRef.current) {
      summaryRef.current = true;
      trackEvent("deck_summary_viewed", null, { deck_date: date, ...stats });
    }
  }, [allDone, date, stats]);

  // Swipe left / right moves along the deck; the card slides in from the side it was swiped towards.
  const dirRef = useRef<1 | -1>(1);
  const dragged = useRef(false);
  const reduceMotion = useReducedMotion();
  const go = useCallback(
    (delta: number) => {
      if (sheetOpen) return;
      dirRef.current = delta > 0 ? 1 : -1;
      setIndex((i) => Math.min(cards.length - 1, Math.max(0, i + delta)));
    },
    [cards.length, sheetOpen],
  );

  const flip = useCallback(() => {
    if (!current || revealed(current)) return;
    flippedAt.current.set(current.v, new Date().toISOString());
    setFlipped((prev) => new Set(prev).add(current.v));
    const shown = shownAt.current.get(current.v);
    trackEvent("card_flipped", current.v, { ms: shown ? Date.now() - Date.parse(shown) : null });
  }, [current, revealed]);

  /** Known / New earn the card weight; Incorrect or incomplete needs a reason, goes to review and earns double. Changing an answer sends it as an edit. */
  const submitStatement = useCallback(
    (kind: StatementAnswer, fb?: FeedbackValue) => {
      if (!current) return;
      enqueue("/api/reviews", {
        clientEventId: uid(),
        versionId: current.v,
        deckDate: date,
        deckId,
        knewIt: kind !== "new",
        verdict: kind === "incorrect" ? "needs_improvement" : "correct",
        shownAt: shownAt.current.get(current.v) ?? null,
        flippedAt: flippedAt.current.get(current.v) ?? null,
        answeredAt: new Date().toISOString(),
        activeMs,
        device: deviceInfo(),
        feedback: fb ? { category: fb.category, suggestedText: fb.suggestedText || null, comment: fb.comment || null } : null,
        ...(editing ? { edit: true } : {}),
      });
      setAnswers((prev) => ({ ...prev, [current.v]: kind }));
      if (editing) {
        toast.success("Answer updated", { description: current.context });
        return;
      }
      // a first answer moves on to the next card that has none (after this one, else any other)
      const next = cards.findIndex((c, i) => i > index && !answers[c.v]);
      const other = cards.findIndex((c) => c.v !== current.v && !answers[c.v]);
      const target = next >= 0 ? next : other;
      if (target >= 0) { dirRef.current = 1; setIndex(target); }
    },
    [current, date, deckId, editing, cards, index, answers, activeMs],
  );

  const answerStatement = useCallback(
    (kind: StatementAnswer) => {
      if (!current || !revealed(current)) return;
      if (!editing && remainingMs > 0) return; // locked until the read time has passed (first answers only)
      if (editing && answers[current.v] === kind && kind !== "incorrect") return; // already the answer
      trackEvent("statement_answered", current.v, { answer: kind, active_ms: activeMs, edit: editing });
      if (kind === "incorrect") {
        setSheetOpen(true);
        trackEvent("feedback_opened", current.v);
        return;
      }
      submitStatement(kind);
    },
    [current, revealed, editing, remainingMs, answers, submitStatement, activeMs],
  );

  const cancelSheet = useCallback(() => {
    setSheetOpen(false);
    if (current) trackEvent("feedback_cancelled", current.v);
  }, [current]);

  // keyboard: Space reveals, 1 / 2 / 3 answer, ← → move along the deck
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheetOpen || showSummary || !current || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (k === "arrowleft") {
        e.preventDefault();
        go(-1);
        return;
      }
      if (k === "arrowright") {
        e.preventDefault();
        go(1);
        return;
      }
      if (!revealed(current)) {
        if (k === " " || k === "enter") {
          if (t?.closest("button, a")) return;
          e.preventDefault();
          flip();
        }
      } else if (k === "1") answerStatement("known");
      else if (k === "2") answerStatement("new");
      else if (k === "3") answerStatement("incorrect");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen, showSummary, current, revealed, flip, go, answerStatement]);

  const progress = dayTotal ? (dayDone / dayTotal) * 100 : 0;

  return (
    <div data-fit-viewport className={cn("min-h-0 w-full flex-1", styles.viewport)}>
      <div className={cn("mx-auto flex min-h-0 w-full max-w-md flex-col px-3 sm:px-4", styles.layout)}>
        <header className={cn("shrink-0", styles.header)}>
          <div className={cn("flex items-center justify-between", styles.headerRow)}>
            <div className="min-w-0">
              <div className={cn("flex flex-wrap font-medium text-muted-foreground", styles.detail, styles.meta)}>
                <span>{dateLabel}</span>
                {current && !showSummary && <span className="tabular-nums">Card {index + 1} of {cards.length}</span>}
              </div>
              <h1 className={cn("font-semibold tracking-tight", styles.title)}>Today’s cards</h1>
            </div>
            <div className="flex items-center gap-1.5">
              <AnimatePresence>
                {(!online || slowSave) && (
                  <motion.span initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
                    <Tooltip>
                      <TooltipTrigger render={<Badge variant="outline" className={cn("gap-1.5", styles.badge, styles.detail, !online && "border-warning/30 bg-warning/10 text-warning")} />}>
                        {online ? <Spinner className="size-3" /> : <CloudOff />}
                        {online ? "Saving" : "Offline"}
                      </TooltipTrigger>
                      <TooltipContent>{online ? "Saving your answers" : "Offline: answers are saved on this device and sent when you reconnect"}</TooltipContent>
                    </Tooltip>
                  </motion.span>
                )}
              </AnimatePresence>
              <Tooltip>
                <TooltipTrigger render={<Badge variant="outline" className={cn("gap-1 font-semibold tabular-nums", styles.badge, styles.detail)} />}>
                  <Flame className="text-warning" />
                  <AnimatedNumber value={streak + (!answeredToday && answeredCount > 0 ? 1 : 0)} />
                </TooltipTrigger>
                <TooltipContent>Daily streak</TooltipContent>
              </Tooltip>
            </div>
          </div>
          {dayTotal > 0 && (
            <div className={cn("flex items-center", styles.progress)}>
              <div className={cn("flex-1 overflow-hidden rounded-full bg-muted", styles.progressTrack)} role="progressbar" aria-label="Today’s card progress" aria-valuenow={dayDone} aria-valuemin={0} aria-valuemax={dayTotal}>
                <motion.div className="h-full rounded-full bg-primary" initial={false} animate={{ width: `${progress}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
              </div>
              <span className={cn("font-mono font-medium text-muted-foreground tabular-nums", styles.detail)}>
                {dayDone}/{dayTotal}
              </span>
            </div>
          )}
        </header>

        {showSummary || !current ? (
          <div className="thin-scroll min-h-0 flex-1 space-y-2 overflow-y-auto p-1">
            {showSummary || answeredTodayTotal >= dailyLimit ? (
              <Summary total={showSummary ? dayTotal : dailyLimit} stats={stats} resumed={!showSummary || initialAnswered.length > 0} limitReached={showSummary ? limitReached : true} />
            ) : <EmptyState />}
            {showSummary && (
              <Button variant="ghost" className="w-full" onClick={() => setReviewingCompleted(true)}>
                Review answered cards
              </Button>
            )}
          </div>
        ) : (
          <>
            <section aria-label="Daily flashcards" className={cn("grid min-h-0 flex-1", styles.session)}>
              <div className={cn("grid min-h-0 place-items-center [container-type:size]", styles.stage)}>
                <div className="relative aspect-[3/4] w-[min(22rem,calc(100cqw-4.75rem),75cqh)]">
                  {/* soft glow behind the card; a little stronger once the answer side is showing */}
                  <motion.div
                    aria-hidden
                    className="pointer-events-none absolute -inset-3 rounded-[2rem] bg-gradient-to-br from-primary/45 via-primary/25 to-warning/30 blur-2xl"
                    initial={false}
                    animate={reduceMotion ? { opacity: 0.6 } : { opacity: revealed(current) ? [0.7, 0.95, 0.7] : [0.45, 0.7, 0.45], scale: [1, 1.04, 1] }}
                    transition={reduceMotion ? { duration: 0 } : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <motion.div
                    key={current.v}
                    className="absolute inset-0 touch-pan-y"
                    data-testid="deck-current"
                    initial={reduceMotion ? false : { opacity: 0, x: dirRef.current * 48 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 28 }}
                    drag={sheetOpen ? false : "x"}
                    dragSnapToOrigin
                    dragElastic={0.5}
                    dragConstraints={{ left: 0, right: 0 }}
                    onDragStart={() => { dragged.current = true; }}
                    onDragEnd={(_, info) => {
                      setTimeout(() => { dragged.current = false; }, 0);
                      if (info.offset.x < -70 || info.velocity.x < -500) go(1);
                      else if (info.offset.x > 70 || info.velocity.x > 500) go(-1);
                    }}
                    onClickCapture={(e) => { if (dragged.current) e.stopPropagation(); }}
                  >
                    <StatementCard
                      key={current.v}
                      card={current}
                      remainingMs={remainingMs}
                      flipped={revealed(current)}
                      onFlip={flip}
                      onShowFrontChange={setShowingQuestion}
                      noTimer={editing}
                      focused
                    />
                  </motion.div>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="absolute top-1/2 right-full mr-1.5 -translate-y-1/2"
                    aria-label="Previous card"
                    data-testid="card-prev"
                    disabled={index === 0}
                    onClick={() => go(-1)}
                  >
                    <ChevronLeft />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="absolute top-1/2 left-full ml-1.5 -translate-y-1/2"
                    aria-label="Next card"
                    data-testid="card-next"
                    disabled={index === cards.length - 1}
                    onClick={() => go(1)}
                  >
                    <ChevronRight />
                  </Button>
                </div>
              </div>

              <div className={cn("mx-auto grid h-full w-full max-w-[22rem] items-center", styles.actions)} data-testid="deck-actions">
                {!revealed(current) ? (
                  <Button size="lg" className="h-full w-full" onClick={flip} data-testid="reveal">
                    Reveal answer
                  </Button>
                ) : (
                  <StatementActions
                    locked={!editing && remainingMs > 0}
                    remainingMs={remainingMs}
                    onAnswer={answerStatement}
                    selected={answers[current.v] ?? null}
                    weight={current.weight}
                    focused
                  />
                )}
              </div>
            </section>

            <FeedbackSheet
              open={sheetOpen}
              originalText={current.back}
              onCancel={cancelSheet}
              onSubmit={(v) => {
                setSheetOpen(false);
                submitStatement("incorrect", v);
                toast.success("Suggestion sent", { description: "Reviewers will see it in their triage queue." });
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}

/** Check mark drawn with pathLength on completion. */
function DoneMark() {
  return (
    <div className="relative mx-auto mb-5 flex size-16 items-center justify-center">
      <motion.span
        className="absolute inset-0 rounded-full bg-success/12"
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
      />
      <svg viewBox="0 0 24 24" className="relative size-8 text-success" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.2, ease: "easeOut" }} />
      </svg>
    </div>
  );
}

function Summary({
  total,
  stats,
  resumed,
  limitReached,
}: {
  total: number;
  stats: { knew: number; missed: number; flagged: number };
  resumed: boolean;
  limitReached: boolean;
}) {
  const answeredNow = stats.knew + stats.missed;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 220, damping: 24 }}
      className="rounded-2xl bg-card p-6 text-center shadow-float ring-1 ring-foreground/[0.08] sm:p-8"
      data-testid="deck-complete"
    >
      <DoneMark />
      <h2 className="text-xl font-semibold tracking-tight">{limitReached ? "All done for today" : "Deck complete"}</h2>
      <p className="mx-auto mt-1.5 max-w-sm text-sm text-pretty text-muted-foreground">
        {answeredNow > 0 && !resumed ? "Thanks! Your answers help keep the knowledge base accurate. " : ""}
        {limitReached
          ? `You’ve reached today’s limit of ${total} card${total === 1 ? "" : "s"}. Sign in tomorrow for a new random set.`
          : "No more cards are available right now. Check back later."}
        {answeredNow > 0 && " You can still move back through the cards above to change an answer."}
      </p>
      {answeredNow > 0 && (
        <dl className="mt-6 grid grid-cols-3 divide-x rounded-xl bg-muted/50 py-3 ring-1 ring-foreground/[0.05]">
          <Stat label="Knew" value={stats.knew} className="text-success" />
          <Stat label="To revisit" value={stats.missed} className="text-destructive" />
          <Stat label="Fixes sent" value={stats.flagged} className="text-warning" />
        </dl>
      )}
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <Link href="/progress" className={cn(buttonVariants({ size: "lg" }), "h-10")}>
          <BarChart3 /> See my progress
        </Link>
        <Link href="/browse" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10")}>
          <Search /> Browse cards
        </Link>
      </div>
    </motion.div>
  );
}

function Stat({ label, value, className }: { label: string; value: number; className: string }) {
  // counts up from zero shortly after the summary appears
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setShown(value), 250);
    return () => clearTimeout(t);
  }, [value]);
  return (
    <div className="flex flex-col-reverse px-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("text-2xl font-semibold tabular-nums", className)}>
        <AnimatedNumber value={shown} />
      </dd>
    </div>
  );
}

function EmptyState() {
  return (
    <Empty className="rounded-2xl border border-dashed bg-card/50 py-14">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Inbox />
        </EmptyMedia>
        <EmptyTitle>No cards available yet</EmptyTitle>
        <EmptyDescription>An administrator needs to sync the knowledge base. Check back later.</EmptyDescription>
      </EmptyHeader>
      <Link href="/browse" className={buttonVariants({ variant: "outline", size: "sm" })}>
        Browse cards <ArrowRight />
      </Link>
    </Empty>
  );
}
