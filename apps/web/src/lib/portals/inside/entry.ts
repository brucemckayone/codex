/**
 * Going into a portal, asked for by its inside once it is on screen, in
 * either look. Not by the page's load: SvelteKit runs that when a pointer
 * rests on a link to it, and looking at a link is not going in.
 *
 * Only when the server said there is something to write (`needsEntry`), so a
 * person's first visit asks once and the visits after it never do.
 */
import type { CourseDashboardData } from '$lib/journeys/types';
import { orgCopy } from '$lib/org-copy/org-copy.svelte';
import { enterPortal, type PortalEntryAnswer } from '$lib/remote/inside.remote';

/**
 * Write it down, then read the person's activity in this space again where
 * this browser holds it: For you and the frame list the portal as theirs, and
 * this tab is not told by the version that moved. Null when there was nothing
 * to ask. It never rejects: a portal nobody wrote down still plays, and the
 * next visit asks again.
 */
export async function goIn(
  dashboard: CourseDashboardData,
  orgId: string | null
): Promise<PortalEntryAnswer | null> {
  if (dashboard.enrollment.needsEntry !== true) return null;
  const answer = await enterPortal({ courseId: dashboard.course.id }).catch(
    (): PortalEntryAnswer => ({ ok: false, why: 'failed' })
  );
  const slug = dashboard.course.organizationSlug;
  if (
    answer.ok &&
    (answer.first || answer.finished.length > 0) &&
    orgId &&
    slug &&
    orgCopy.has(orgId, 'activity')
  ) {
    void orgCopy.refresh({ id: orgId, slug }, ['activity']);
  }
  return answer;
}
