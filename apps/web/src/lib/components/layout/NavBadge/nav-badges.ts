/**
 * The frame's badges (Codex-4mxee.10.6; prototype H, kit/app.js `.ap-dot`):
 * a small mark on a place in the frame's navigation (the dock, the
 * sidebar), each with its own meaning and its own words for a screen reader.
 * `NavBadge` draws one; each is found by what it means (`data-badge`),
 * never by its place, so one badge's change never touches another (round
 * U2: H's "first .ap-dot" hid the payment dot). Part 10.7 adds a failed
 * payment's badge beside this one (`payment`: a plan at this org is past
 * due, `$lib/membership/payments-due.svelte`).
 */
import type { SavedItem } from '@codex/access';

/** Each badge's name, its `data-badge`. */
export type NavBadgeKind = 'saved' | 'payment';

/**
 * Saved, on Your library: something of this org's is saved (H shows the
 * dock's dot "while you have something saved").
 */
export function savedHere(
  saved: readonly Pick<SavedItem, 'content'>[],
  orgId: string | null
): boolean {
  if (!orgId) return false;
  return saved.some((item) => item.content.organizationId === orgId);
}
