/**
 * The sidebar's two lists for people inside (Codex-4mxee.4.2), as pure
 * selections so they are tested without a browser.
 *
 * - Your portals, with how far you are: the portals you are enrolled in, in
 *   the order the library's shelf shows them; four, then "All N".
 * - History: what Continue does not hold. What you finished here, newest
 *   first, five at most. What is under way stays Continue's, so nothing shows
 *   twice. (The prototype also lists what you only looked at; the app keeps no
 *   record of that yet, so it waits for Your library's History, epic 7.)
 */
import type { UserLibraryResponse } from '@codex/access';
import type { ForYouPortal } from '$lib/for-you/types';
import type { EnrolledCourseSummary } from '$lib/journeys/types';
import { historyFinishedAt } from '$lib/library/history';
import { formatRelativeTime } from '$lib/utils/format';
import * as m from '$paraglide/messages';

/** How many of your portals the sidebar shows before "All N". */
export const SIDEBAR_PORTALS_SHOWN = 4;
/** How many rows History shows. */
export const SIDEBAR_HISTORY_SHOWN = 5;

export interface SidebarPortal {
  id: string;
  slug: string;
  title: string;
  coverImageUrl: string | null;
  /** 0 to 100. */
  percent: number;
  /** How far, under its name: "2 of 4 practices" (prototype H's row). */
  howFar: string;
  /** Practices done, of its total (the piece page's "You are 2 of 4 in"). */
  done: number;
  total: number;
  /**
   * How far in each stage, for a look that draws a ring for each. Absent where
   * their path was not read: past the first few, or its read failed.
   */
  stages?: { done: number; total: number }[];
}

/** A portal's how-far line, as Your portal words it. */
function howFarOf(progress: EnrolledCourseSummary['progress']): string {
  if (progress.status === 'not-started') return m.for_you_portal_not_started();
  if (progress.status === 'completed') return m.for_you_portal_finished();
  return m.for_you_portal_practices({
    done: String(progress.done),
    total: String(progress.total),
  });
}

/**
 * The enrolled portals the sidebar can link to (a portal with no slug has no
 * page). `paths`: the same portals as For you holds them, for their stages.
 */
export function toSidebarPortals(
  courses: readonly EnrolledCourseSummary[],
  paths: readonly Pick<ForYouPortal, 'courseId' | 'path'>[] = []
): SidebarPortal[] {
  const out: SidebarPortal[] = [];
  for (const { course, progress } of courses) {
    if (!course.slug) continue;
    const path = paths.find((portal) => portal.courseId === course.id)?.path;
    out.push({
      id: course.id,
      slug: course.slug,
      title: course.title,
      coverImageUrl: course.coverImageUrl,
      percent: Math.max(0, Math.min(100, Math.round(progress.percent))),
      howFar: howFarOf(progress),
      done: progress.done,
      total: progress.total,
      ...(path?.stages.length
        ? { stages: path.stages.map(({ done, total }) => ({ done, total })) }
        : {}),
    });
  }
  return out;
}

type LibraryItem = UserLibraryResponse['items'][number];

export interface SidebarHistoryEntry {
  id: string;
  slug: string;
  title: string;
  organizationSlug: string | null;
  thumbnailUrl: string | null;
  contentType: string;
  /** ISO: when it was finished (marked done, or last played to its end). */
  finishedAt: string;
}

/** History's line: when it was finished, in the app's relative words. */
export function historyLine(finishedAt: string): string {
  return m.frame_history_finished_when({
    when: formatRelativeTime(finishedAt),
  });
}

/** This org's finished pieces, newest first. */
export function selectSidebarHistory(
  items: readonly LibraryItem[],
  orgId: string,
  limit = SIDEBAR_HISTORY_SHOWN
): SidebarHistoryEntry[] {
  const out: SidebarHistoryEntry[] = [];
  for (const item of items) {
    if (item.content.organizationId !== orgId) continue;
    const at = historyFinishedAt(item);
    if (!at) continue;
    out.push({
      id: item.content.id,
      slug: item.content.slug,
      title: item.content.title,
      organizationSlug: item.content.organizationSlug,
      thumbnailUrl: item.content.thumbnailUrl,
      contentType: item.content.contentType,
      finishedAt: at,
    });
  }
  return out
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))
    .slice(0, limit);
}
