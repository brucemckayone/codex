/**
 * What the inside of a portal writes down, in either look: that somebody has
 * gone in, and each practice they tick off. After either, this tab's copy of
 * their activity here is read again: For you and the frame draw their portals
 * from it, and the version that moved is for their other tabs.
 */
import { markPracticeComplete } from '$lib/collections';
import type {
  CompletionSource,
  CourseDashboardData,
  FinishedPortal,
} from '$lib/journeys/types';
import { orgCopy } from '$lib/org-copy/org-copy.svelte';
import { enterPortal, type PortalEntryAnswer } from '$lib/remote/inside.remote';

/** Only where this browser holds it: a place that never drew it reads it itself. */
function readActivityAgain(
  dashboard: CourseDashboardData,
  orgId: string | null
): void {
  const slug = dashboard.course.organizationSlug;
  if (!orgId || !slug || !orgCopy.has(orgId, 'activity')) return;
  void orgCopy.refresh({ id: orgId, slug }, ['activity']);
}

/**
 * Going in, asked for once the inside is on screen. Not by the page's load:
 * SvelteKit runs that when a pointer rests on a link to it, and looking at a
 * link is not going in. Only when the server said there is something to write
 * (`needsEntry`), so a first visit asks once and the visits after it never do.
 *
 * Null when there was nothing to ask. It never rejects: a portal nobody wrote
 * down still plays, and the next visit asks again.
 */
export async function goIn(
  dashboard: CourseDashboardData,
  orgId: string | null
): Promise<PortalEntryAnswer | null> {
  if (dashboard.enrollment.needsEntry !== true) return null;
  const answer = await enterPortal({ courseId: dashboard.course.id }).catch(
    (): PortalEntryAnswer => ({ ok: false, why: 'failed' })
  );
  if (answer.ok && (answer.first || answer.finished.length > 0)) {
    readActivityAgain(dashboard, orgId);
  }
  return answer;
}

/**
 * Tick a practice off. The browser's own copy has it at once; what this
 * answers comes with the server's: the portals it finished, usually none, and
 * not always the one on screen (a piece can be in two). Never rejects; a tick
 * that didn't reach the server is sent again later, and answers none now.
 */
export async function tickOff(
  dashboard: CourseDashboardData,
  orgId: string | null,
  contentId: string,
  source: CompletionSource = 'manual'
): Promise<FinishedPortal[]> {
  const finished = await markPracticeComplete(contentId, source);
  readActivityAgain(dashboard, orgId);
  return finished;
}
