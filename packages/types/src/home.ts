import type { LicenceModuleKey } from "./licence";

/**
 * The "Needs your attention" strip at the top of every home page (1.1).
 * Each tone means the same thing everywhere, whoever is signed in:
 * URGENT = overdue or not done (red), WAITING = waiting on you (amber),
 * UPCOMING = coming up (blue), DONE = all good (green).
 */
export type AttentionTone = "URGENT" | "WAITING" | "UPCOMING" | "DONE";

export interface AttentionItem {
  /** Stable id, e.g. "fees.overdue". */
  key: string;
  tone: AttentionTone;
  /** How many things. */
  count: number;
  /** Rupees, for money items (shown instead of the count). */
  amount: number | null;
  /** What the number counts, e.g. "fees overdue". */
  label: string;
  /** One line of context, e.g. "12 students · oldest 34 days". */
  detail: string | null;
  /** Where to deal with it, in the caller's own app. */
  href: string;
  /** The link's words, e.g. "Send reminders". */
  action: string;
  /** The licensed module it belongs to; null for core features. */
  module: LicenceModuleKey | null;
}

export interface AttentionView {
  /** Most urgent first; only things that need doing (count > 0). */
  items: AttentionItem[];
  generatedAt: string;
}

/** Sort order of the tones, most urgent first. */
export const ATTENTION_TONE_ORDER: Record<AttentionTone, number> = {
  URGENT: 0,
  WAITING: 1,
  UPCOMING: 2,
  DONE: 3,
};

export function sortAttention<T extends Pick<AttentionItem, "tone" | "count">>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => ATTENTION_TONE_ORDER[a.tone] - ATTENTION_TONE_ORDER[b.tone] || b.count - a.count,
  );
}
