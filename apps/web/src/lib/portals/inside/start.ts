/**
 * Start practice on a portal's card (For you's Your portal, and Portals):
 * it opens the inside at that practice, playing there (Codex-4mxee.11.3; the
 * owner, 2026-12-02, prototype H round P8 §1.4). It used to open the old
 * in-course player page.
 *
 * The press does two things. Its link opens the inside at the practice; and,
 * for a film or recording, the press starts the layout's one player IN THE
 * TAP (`player.start` must be called there, with no await before it: iOS
 * only lets an element play from a tap). The inside's stage then takes the
 * same playing element into its page. A reading only opens.
 */
import { player } from '$lib/components/player/global-player.svelte';
import type { PracticeContentType } from '$lib/journeys/types';
import { insideHref } from './address';

interface StartPortal {
  courseSlug: string | null;
  courseId: string;
  title: string;
}

interface StartPractice {
  contentId: string;
  slug: string | null;
  title: string;
  contentType: PracticeContentType;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
}

/** The inside of the portal, at this practice. */
export function startPracticeHref(
  portal: StartPortal,
  practice: Pick<StartPractice, 'slug' | 'contentId'>
): string {
  return insideHref(
    portal.courseSlug || portal.courseId,
    practice.slug ?? practice.contentId
  );
}

/**
 * In the press: a film or recording starts playing; the link then opens the
 * inside. `hosted` is the card's `hasPlayerHost()`, read while the card is
 * made: the host is a Svelte context, and asked for in the tap it throws.
 */
export function startPracticeInTap(
  event: MouseEvent,
  portal: StartPortal,
  practice: StartPractice,
  hosted: boolean
): void {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  if (practice.contentType === 'written' || !hosted) return;
  const minutes = practice.durationSeconds
    ? Math.max(1, Math.round(practice.durationSeconds / 60))
    : null;
  player.start(
    {
      id: practice.contentId,
      kind: practice.contentType,
      title: practice.title,
      href: startPracticeHref(portal, practice),
      poster: practice.thumbnailUrl,
      durationSeconds: practice.durationSeconds,
      line: [
        practice.contentType === 'video' ? 'Video' : 'Recording',
        minutes ? `${minutes} min` : null,
      ]
        .filter(Boolean)
        .join(' · '),
    },
    // (it plays on its own: at its end it counts as done, and the inside offers the next)
    { queue: [], from: portal.title }
  );
}
