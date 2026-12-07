"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, PencilLine, BookOpenCheck, MousePointerClick } from "lucide-react";
import type { ClientCard } from "@/lib/deck";
import { FLAG_POINTS_MULTIPLIER, READ_LOCK_ENABLED } from "@/lib/cards/spec";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { LevelChip } from "./LevelChip";
import { RichText } from "./RichText";

export type StatementAnswer = "known" | "new" | "incorrect";

const face = "backface-hidden relative [grid-area:1/1] flex flex-col overflow-hidden rounded-2xl bg-card";
const readingArea = "thin-scroll flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain";
const centeredText = "m-auto w-fit max-w-full shrink-0 text-left wrap-anywhere";

/**
 * A generated card: the question (statement title) on the front. Tap or press Space to flip it and read the
 * description on the back. The answer buttons (StatementActions) appear after the flip.
 */
export function StatementCard({
  card,
  remainingMs,
  flipped: revealed,
  onFlip,
  onShowFrontChange,
  noTimer = false,
  focused = false,
}: {
  card: ClientCard;
  remainingMs: number;
  flipped: boolean;
  onFlip: () => void;
  onShowFrontChange?: (showFront: boolean) => void;
  /** the card was already answered (it is being looked at or changed): no read timer */
  noTimer?: boolean;
  focused?: boolean;
}) {
  const reduce = useReducedMotion();
  const animateFlip = !reduce;
  // After the reveal, clicking the card turns it back to the question and again to the description. Purely visual:
  // the answer buttons and read timing stay driven by `revealed`.
  const [showFront, setShowFront] = useState(false);
  useEffect(() => setShowFront(false), [revealed, card.v]);
  const flipped = revealed && !showFront;
  const need = card.minRead * 1000;
  const done = need > 0 ? Math.min(1, 1 - remainingMs / need) : 1;
  const faceClass = cn(
    face,
    focused
      ? "h-full border p-[clamp(0.5rem,4cqh,1rem)] shadow-card after:h-[clamp(0px,calc(25cqh-2rem),2.5rem)] after:shrink-0"
      : "h-[var(--card-h,380px)] p-5 shadow-float ring-1 ring-foreground/[0.08] sm:p-7",
  );

  const Meta = ({ timer = false }: { timer?: boolean }) => (
    <div className={cn("flex shrink-0 flex-col items-start gap-1.5", timer && READ_LOCK_ENABLED && !noTimer && (focused ? "pr-6" : "pr-9"))}>
      <div className={cn("w-full min-w-0", !focused && "flex flex-wrap items-center gap-1.5")}>
        <Badge variant="secondary" className={cn("h-auto min-w-0 max-w-full rounded-lg py-0.5 leading-snug", focused ? "block w-fit truncate text-[10px]" : "break-words whitespace-normal")} title={card.context}>
          {card.context}
        </Badge>
      </div>
      {card.level && <LevelChip level={card.level} weight={card.weight} />}
      {timer && READ_LOCK_ENABLED && !noTimer && (
        <svg viewBox="0 0 24 24" className={cn("absolute top-5 right-5 size-6 -rotate-90 sm:top-7 sm:right-7", focused && "top-2.5 right-2.5 size-5 sm:top-4 sm:right-4")} role="progressbar" aria-label="Read time" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done * 100)} data-testid="read-timer">
          {/* a solid blue disc that fills clockwise as the read time passes */}
          <circle cx="12" cy="12" r="11" className="fill-primary/15" />
          <circle cx="12" cy="12" r="5.5" fill="none" strokeWidth="11" className="stroke-primary transition-[stroke-dashoffset] duration-200" strokeDasharray={2 * Math.PI * 5.5} strokeDashoffset={2 * Math.PI * 5.5 * (1 - done)} />
        </svg>
      )}
    </div>
  );

  return (
    <div className={focused ? "perspective h-full" : "perspective"} data-testid="flashcard" data-statement="true">
      <motion.div
        className={cn("grid cursor-pointer grid-cols-[minmax(0,1fr)]", focused && "h-full grid-rows-[minmax(0,1fr)]", animateFlip && "preserve-3d")}
        animate={animateFlip ? { rotateY: flipped ? 180 : 0 } : undefined}
        transition={{ type: "spring", stiffness: 170, damping: 20 }}
        onClick={() => {
          if (!revealed) return onFlip();
          setShowFront(!showFront);
          onShowFrontChange?.(!showFront);
        }}
        role="button"
        tabIndex={-1}
        aria-label={flipped ? "Description side" : "Question side. Reveal the description"}
      >
        {/* front: the question */}
        <div
          className={cn(faceClass, "group", focused && !animateFlip && flipped && "hidden")}
          style={!animateFlip && !focused ? { visibility: flipped ? "hidden" : "visible" } : undefined}
          aria-hidden={flipped}
        >
          <Meta />
          <div className={focused ? cn(readingArea, "py-2") : "thin-scroll flex min-h-0 flex-1 items-center overflow-y-auto py-6"}>
            <h2 className={cn(
              "leading-snug tracking-tight whitespace-pre-line",
              focused ? cn(centeredText, "text-[length:clamp(0.875rem,4cqh,1.5rem)] font-semibold") : "text-lg font-bold text-balance sm:text-xl",
            )} data-testid="statement-title">
              {card.front}
            </h2>
          </div>
          {!focused && (
            <p className="hide-mouse flex items-center gap-2 text-xs text-muted-foreground">
              <MousePointerClick className="size-3.5 transition-transform group-hover:-rotate-12" />
              <span>Tap the card to read the description</span>
            </p>
          )}
        </div>

        {/* back: the description */}
        <div
          className={cn(faceClass, focused && !animateFlip && !flipped && "hidden")}
          style={animateFlip ? { transform: "rotateY(180deg)" } : focused ? undefined : { visibility: flipped ? "visible" : "hidden" }}
          aria-hidden={!flipped}
        >
          <Meta timer />
          <p className={focused ? "sr-only" : "mt-4 text-[11px] font-medium tracking-wider text-primary uppercase"}>Description</p>
          <div className={focused ? cn(readingArea, "mt-2") : "contents"}>
            <RichText
              text={card.back}
              className={cn(
                "space-y-2",
                focused
                  ? cn(centeredText, "text-[length:clamp(0.75rem,3.5cqh,1rem)] leading-snug")
                  : "thin-scroll mt-2 min-h-0 flex-1 overflow-y-auto pr-1 pb-6 text-[15px] leading-relaxed sm:text-base [mask-image:linear-gradient(to_bottom,black_calc(100%-1.5rem),transparent)]",
              )}
              testId="statement-body"
            />
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/** The three answers. Locked (disabled) until the read time has passed. */
export function StatementActions({
  locked,
  remainingMs,
  onAnswer,
  selected = null,
  weight = 0,
  focused = false,
}: {
  /** points of the card for a normal answer; reporting it as incorrect or incomplete earns double */
  weight?: number;
  locked: boolean;
  remainingMs: number;
  onAnswer: (a: StatementAnswer) => void;
  /** the answer chosen so far, highlighted on its button */
  selected?: StatementAnswer | null;
  focused?: boolean;
}) {
  const hint = locked ? `Unlocks in ${Math.ceil(remainingMs / 1000)}s` : undefined;
  const action = cn("h-auto flex-col gap-1 py-2.5", focused && "h-full min-w-0 gap-0.5 px-1 py-1 text-center text-xs");
  return (
    <section aria-label={focused ? "Rate this flashcard" : undefined} aria-labelledby={focused ? undefined : "q-statement"} className={focused ? "h-full min-h-0" : undefined}>
      {!focused && (
        <div className="mb-2 flex items-center justify-between">
          <h2 id="q-statement" className="text-sm font-semibold">
            Is this statement right, and did you know it?
          </h2>
          <span className="hide-touch text-xs text-muted-foreground">
            <KbdGroup>
              <Kbd>1</Kbd>
              <Kbd>2</Kbd>
              <Kbd>3</Kbd>
            </KbdGroup>
          </span>
        </div>
      )}
      <div className={cn("grid grid-cols-3 gap-2", focused && "h-full gap-1.5")}>
        <Button
          variant="outline"
          className={cn(action, "hover:border-success/40 hover:bg-success/[0.06] [&_svg]:text-success", selected === "known" && "border-success bg-success/10")}
          aria-pressed={selected === "known"}
          aria-label={focused ? "Known and correct" : undefined}
          disabled={locked}
          title={hint}
          onClick={() => onAnswer("known")}
          data-testid="answer-known"
        >
          <Check className={focused ? "size-4" : "size-5"} />
          <span className="leading-tight">{focused ? "Known" : "Known and correct"}</span>
        </Button>
        <Button variant="outline" className={cn(action, selected === "new" && "border-primary bg-primary/10")} aria-pressed={selected === "new"} disabled={locked} title={hint} onClick={() => onAnswer("new")} data-testid="answer-new">
          <BookOpenCheck className={focused ? "size-4" : "size-5"} />
          <span className="leading-tight">New to me</span>
        </Button>
        <Button
          variant="outline"
          className={cn(action, "hover:border-warning/50 hover:bg-warning/[0.08] [&_svg]:text-warning", selected === "incorrect" && "border-warning bg-warning/10")}
          aria-pressed={selected === "incorrect"}
          aria-label={focused ? "Incorrect or incomplete" : undefined}
          disabled={locked}
          title={hint ?? (focused && weight > 0 ? `${weight * FLAG_POINTS_MULTIPLIER} points` : undefined)}
          onClick={() => onAnswer("incorrect")}
          data-testid="answer-incorrect"
        >
          <PencilLine className={focused ? "size-4" : "size-5"} />
          <span className="leading-tight">{focused ? "Needs fix" : "Incorrect or incomplete"}</span>
          {!focused && weight > 0 && <span className="text-[11px] font-normal text-muted-foreground">{weight * FLAG_POINTS_MULTIPLIER} points</span>}
        </Button>
      </div>
    </section>
  );
}
