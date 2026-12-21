/**
 * Ticket attachments for the model. Only images are downloaded (portal host over https, size capped); other files are
 * listed by name in the ticket context. Port of agent.py `_image_blocks`.
 */
import { FI_ATTACH_HOST, type TicketFile } from "./ticket";

const IMAGE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };
export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 5_000_000;

export interface ImageBlock {
  mediaType: string;
  /** base64 */
  data: string;
}

const extOf = (name: string) => {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i).toLowerCase();
};

export async function loadImages(files: TicketFile[]): Promise<ImageBlock[]> {
  const out: ImageBlock[] = [];
  for (const f of files) {
    if (out.length >= MAX_IMAGES) break;
    const type = IMAGE_TYPES[extOf(f.name)];
    let u: URL;
    try {
      u = new URL(f.url);
    } catch {
      continue;
    }
    if (!type || u.protocol !== "https:" || u.hostname !== FI_ATTACH_HOST) continue;
    try {
      const res = await fetch(u, { signal: AbortSignal.timeout(30_000), redirect: "error" });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length <= MAX_IMAGE_BYTES) out.push({ mediaType: type, data: buf.toString("base64") });
    } catch {
      /* a missing screenshot must not block the answer */
    }
  }
  return out;
}
