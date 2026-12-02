import Link from "next/link";
import { Layers } from "lucide-react";

export function FlashcardWidget({ completed, total }: { completed: number; total: number }) {
  const progress = total > 0 ? (completed / total) * 100 : 0;
  const status = total > 0 ? `${completed} of ${total} complete` : "No cards today";

  return (
    <Link
      href="/today"
      aria-label={`Flashcards, ${status}`}
      title={status}
      className="grid w-12 justify-items-center gap-1.5 rounded-xl border bg-card px-1.5 py-1.5 shadow-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
        <Layers aria-hidden className="size-3.5" />
      </span>
      <span className="text-[11px] leading-none font-medium text-muted-foreground tabular-nums">
        {total > 0 ? `${completed}/${total}` : "Empty"}
      </span>
      {total > 0 && (
        <span aria-hidden className="h-0.75 w-full overflow-hidden rounded-full bg-muted">
          <span className="block h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
        </span>
      )}
    </Link>
  );
}
