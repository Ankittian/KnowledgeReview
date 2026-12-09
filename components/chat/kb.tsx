"use client";

export type KbReadOnly = "unconfigured";

/** Same wording the send/retry routes answer with (kb_read_only, D17 / D19). */
export const KB_READ_ONLY_TEXT: Record<KbReadOnly, string> = {
  unconfigured: "SpectrumERP-new is not available right now.",
};

export interface KbReadOnlyState {
  reason: KbReadOnly;
  text: string;
}

export const readOnlyState = (reason: KbReadOnly | null | undefined): KbReadOnlyState | null =>
  reason ? { reason, text: KB_READ_ONLY_TEXT[reason] } : null;

/** A failed API call, keeping the machine-readable `code` (and `reason`) the chat routes add to their 403s. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly reason?: string,
  ) {
    super(message);
  }
}
