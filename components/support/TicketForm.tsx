"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LifeBuoy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Enter a ticket's yearly document number: opens a chat about it and goes straight to the first answer. */
export function TicketForm() {
  const router = useRouter();
  const [docNo, setDocNo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open(e: React.FormEvent) {
    e.preventDefault();
    const value = docNo.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/support/open", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ docNo: value }) });
      if (res.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent("/support")}`;
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { conversationId?: string; error?: string };
      if (!res.ok || !data.conversationId) {
        setError(data.error ?? `Request failed (${res.status})`);
        setBusy(false);
        return;
      }
      router.push(`/chat/${data.conversationId}`);
    } catch {
      setError("Could not reach the server. Try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={open} className="flex flex-col gap-2 sm:flex-row" data-testid="ticket-form">
      <div className="relative flex-1">
        <LifeBuoy className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          value={docNo}
          onChange={(e) => setDocNo(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          placeholder="Ticket document no, e.g. 211226001"
          className="h-10 pl-9"
          aria-label="Ticket document number"
          aria-invalid={!!error}
          data-testid="ticket-input"
        />
      </div>
      <Button type="submit" size="lg" disabled={busy || !docNo.trim()} data-testid="ticket-open">
        {busy ? (
          <>
            <Loader2 className="size-4 animate-spin" /> Fetching ticket…
          </>
        ) : (
          "Open ticket"
        )}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive sm:basis-full" data-testid="ticket-error">
          {error}
        </p>
      )}
    </form>
  );
}
