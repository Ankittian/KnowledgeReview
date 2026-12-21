import { FileText, Image as ImageIcon, LifeBuoy, Paperclip } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export interface TicketView {
  no: string;
  fields: { label: string; value: string }[];
  files: { name: string; url: string; size: number | null; image: boolean }[];
}

const STATUS_FIELDS = new Set(["Status", "Priority"]);

function size(n: number | null) {
  if (!n) return null;
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;
}

/** The ticket this chat is about: its fields (as the assistant sees them) and attachments. Shown at the top of the chat. */
export function TicketCard({ ticket }: { ticket: TicketView }) {
  const badges = ticket.fields.filter((f) => STATUS_FIELDS.has(f.label));
  const rest = ticket.fields.filter((f) => !STATUS_FIELDS.has(f.label) && f.label !== "Ticket" && f.label !== "Subject" && f.label !== "Description");
  const subject = ticket.fields.find((f) => f.label === "Subject")?.value;
  const description = ticket.fields.find((f) => f.label === "Description")?.value;
  const images = ticket.files.filter((f) => f.image);
  const others = ticket.files.filter((f) => !f.image);

  return (
    <section className="mx-auto mt-3 w-full max-w-3xl rounded-xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.08]" aria-label={`Ticket ${ticket.no}`} data-testid="ticket-card">
      <div className="flex flex-wrap items-center gap-2">
        <LifeBuoy className="size-4 text-muted-foreground" aria-hidden />
        <span className="text-sm font-semibold">Ticket {ticket.no}</span>
        {badges.map((b) => (
          <Badge key={b.label} variant="secondary" className="font-normal" title={b.label}>
            {b.value}
          </Badge>
        ))}
      </div>
      {subject && <p className="mt-2 text-sm font-medium text-balance">{subject}</p>}
      {description && description !== subject && <p className="mt-1 line-clamp-4 text-sm whitespace-pre-line text-muted-foreground">{description}</p>}

      {rest.length > 0 && (
        <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {rest.map((f) => (
            <div key={f.label} className="flex min-w-0 gap-2">
              <dt className="shrink-0 text-muted-foreground">{f.label}</dt>
              <dd className="min-w-0 break-words whitespace-pre-line">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-3 border-t pt-3" data-testid="ticket-attachments">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Paperclip className="size-3.5" aria-hidden /> Attachments ({ticket.files.length})
        </p>
        {ticket.files.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">No attachments on this ticket.</p>
        ) : (
          <>
            {images.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {images.map((f) => (
                  <li key={f.url}>
                    <a href={f.url} target="_blank" rel="noopener noreferrer" className="group block w-28 overflow-hidden rounded-lg ring-1 ring-foreground/10 transition-shadow hover:ring-foreground/25" title={f.name}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- portal screenshot, not optimisable */}
                      <img src={f.url} alt={f.name} loading="lazy" referrerPolicy="no-referrer" className="h-20 w-full bg-muted object-cover" />
                      <span className="flex items-center gap-1 truncate px-1.5 py-1 text-[11px] text-muted-foreground">
                        <ImageIcon className="size-3 shrink-0" aria-hidden /> <span className="truncate">{f.name}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {others.length > 0 && (
              <ul className="mt-2 space-y-1">
                {others.map((f) => (
                  <li key={f.url}>
                    <a href={f.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 text-sm hover:underline">
                      <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="truncate">{f.name}</span>
                      {size(f.size) && <span className="shrink-0 text-xs text-muted-foreground">{size(f.size)}</span>}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}
