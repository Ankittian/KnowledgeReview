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
      className="grid w-full justify-items-center gap-1 rounded-xl border bg-card px-0.5 py-1 shadow-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none @lg/chat-pane:gap-1.5 @lg/chat-pane:px-1.5 @lg/chat-pane:py-1.5"
    >
      <span className="grid size-5 place-items-center rounded-md bg-primary/10 text-primary @lg/chat-pane:size-6">
        <Layers aria-hidden className="size-3.5" />
      </span>
      <span className="text-[10px] leading-none font-medium text-muted-foreground tabular-nums @lg/chat-pane:text-[11px]">
        {total > 0 ? `${completed}/${total}` : "Empty"}
      </span>
      {total > 0 && (
        <span aria-hidden className="h-0.75 w-3/4 overflow-hidden rounded-full bg-muted @lg/chat-pane:w-full">
          <span className="block h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
        </span>
      )}
    </Link>
  );
}
