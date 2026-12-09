"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

/** Shown when a page throws: say what happened, offer a retry, and give a way out. */
export function ErrorScreen({ error, reset, fullPage = false }: { error: Error & { digest?: string }; reset: () => void; fullPage?: boolean }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert" className={fullPage ? "flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center" : "mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center"}>
      <span className="flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive" aria-hidden>
        <TriangleAlert className="size-5" />
      </span>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">We couldn’t load this page. Try again, and if it keeps happening, tell an admin.</p>
        {error.digest && <p className="mt-2 font-mono text-xs text-muted-foreground">Reference: {error.digest}</p>}
      </div>
      <div className="flex gap-2">
        <Button onClick={reset}>
          <RotateCcw /> Try again
        </Button>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Go home
        </Link>
      </div>
    </div>
  );
}
