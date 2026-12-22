/**
 * The Publish step's "Who can watch" (Codex-a6ofh.2.4) as the draft session
 * holds it: one group, so a save sends the kind, the price and the plans
 * together (the schema's refines read them together).
 */
import type { ContentAccessKind } from '$lib/utils/content-access';
import type { DraftAccess } from './draft-session.svelte';

/**
 * The creator picked a kind. One with no price and no plans clears both: the
 * save turns the plans' switch off and the server clears the ticks, so the
 * picker starts empty if they come back to a tiered kind. Plans never read
 * (`null`) stay unread: a save never sends a set it did not read.
 */
export function withKind(
  access: DraftAccess,
  kind: ContentAccessKind
): DraftAccess {
  if (kind === 'paid' || kind === 'subscribers') return { ...access, kind };
  return { kind, priceCents: 0, tierIds: access.tierIds === null ? null : [] };
}

/** `1,000` or `12,345.50`: commas between whole groups of three. */
const GROUPED = /^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d*)?$/;
/** `12,50`: a comma as the decimal point. Never three digits after it: that is a group. */
const DECIMAL_COMMA = /^\d+,\d{0,2}$/;
/** `12`, `12.50`, `.50`, and `12.` while it is being typed. */
const PLAIN = /^(?:\d+\.?\d*|\.\d+)$/;

/**
 * A price as typed, in pounds, in pence; blank is £0. `null` when it cannot
 * be read, so the field can say so: `parseFloat` stopped at the first comma
 * and read "1,000" as £1, which is a price the server accepts.
 */
export function readPrice(text: string): number | null {
  const typed = text.replace(/\s/g, '').replace(/^£/, '');
  if (typed === '') return 0;
  let plain = typed;
  if (GROUPED.test(typed)) plain = typed.replaceAll(',', '');
  else if (DECIMAL_COMMA.test(typed)) plain = typed.replace(',', '.');
  if (!PLAIN.test(plain)) return null;
  return Math.round(Number(plain) * 100);
}

/** {@link readPrice} for a save: what cannot be read is £0, which nothing is sold at. */
export function priceCentsOf(text: string): number {
  return readPrice(text) ?? 0;
}

/** The price as typed: {@link priceCentsOf}. */
export function withPrice(access: DraftAccess, text: string): DraftAccess {
  return { ...access, priceCents: priceCentsOf(text) };
}

/** The price field's words for a price: `12.00`. */
export function priceText(cents: number): string {
  return (cents / 100).toFixed(2);
}
