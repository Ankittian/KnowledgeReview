/**
 * Ticket attachments for the model: images and PDFs are downloaded (portal host over https, size capped) and shown to
 * Claude with the first message. Other files (Word, Excel ...) are listed by name in the ticket context, because the
 * Claude API accepts only images and PDFs as file input. Port of agent.py `_image_blocks`, plus PDFs.
 */
import { FI_ATTACH_HOST, type TicketFile } from "./ticket";

const IMAGE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };
const PDF_EXT = ".pdf";
export const MAX_IMAGES = 5;
export const MAX_PDFS = 3;
export const MAX_IMAGE_BYTES = 5_000_000;
export const MAX_PDF_BYTES = 10_000_000;

export interface AttachmentBlock {
  kind: "image" | "pdf";
  mediaType: string;
  /** base64 */
  data: string;
}

const extOf = (name: string) => {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i).toLowerCase();
};

export async function loadAttachments(files: TicketFile[]): Promise<AttachmentBlock[]> {
  const out: AttachmentBlock[] = [];
  let images = 0;
  let pdfs = 0;
  for (const f of files) {
    const ext = extOf(f.name);
    const kind = ext === PDF_EXT ? "pdf" : IMAGE_TYPES[ext] ? "image" : null;
    if (!kind || (kind === "image" ? images >= MAX_IMAGES : pdfs >= MAX_PDFS)) continue;
    let u: URL;
    try {
      u = new URL(f.url);
    } catch {
      continue;
    }
    if (u.protocol !== "https:" || u.hostname !== FI_ATTACH_HOST) continue;
    try {
      const res = await fetch(u, { signal: AbortSignal.timeout(30_000), redirect: "error" });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > (kind === "pdf" ? MAX_PDF_BYTES : MAX_IMAGE_BYTES)) continue;
      if (kind === "pdf" && buf.subarray(0, 5).toString("latin1") !== "%PDF-") continue; // not really a PDF
      out.push({ kind, mediaType: kind === "pdf" ? "application/pdf" : IMAGE_TYPES[ext], data: buf.toString("base64") });
      if (kind === "pdf") pdfs++;
      else images++;
    } catch {
      /* a missing attachment must not block the answer */
    }
  }
  return out;
}
