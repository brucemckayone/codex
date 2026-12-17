/**
 * Start practice on a portal's card opens the inside and plays there
 * (Codex-4mxee.11.3; the owner, 2026-12-02, H round P8 §1.4).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { start } = vi.hoisted(() => ({ start: vi.fn() }));
// As Svelte has it: the host is a context, read only while a component is
// made, and asked for in a tap it throws (lifecycle_outside_component; the
// first build asked in the tap, and Start practice did nothing).
vi.mock('$lib/components/player/global-player.svelte', () => ({
  player: { start },
  hasPlayerHost: () => {
    throw new Error('lifecycle_outside_component');
  },
}));

import { startPracticeHref, startPracticeInTap } from './start';

const film = {
  contentId: 'c-1',
  slug: 'morning-flow',
  title: 'Morning flow',
  contentType: 'video' as const,
  durationSeconds: 1320,
  thumbnailUrl: 'https://cdn.test/m.jpg',
};
const portal = {
  courseSlug: 'tending-the-grief',
  courseId: 'course-1',
  title: 'Tending the Grief',
};
const tap = (over: Partial<MouseEvent> = {}) =>
  ({
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    ...over,
  }) as MouseEvent;

describe('Start practice', () => {
  beforeEach(() => {
    start.mockReset();
  });

  it('links into the inside at that practice', () => {
    expect(startPracticeHref(portal, film)).toBe(
      '/journeys/tending-the-grief/dashboard?at=morning-flow'
    );
    expect(
      startPracticeHref({ ...portal, courseSlug: '' }, { ...film, slug: null })
    ).toBe('/journeys/course-1/dashboard?at=c-1');
  });

  it('starts a film or recording in the tap, so it plays there, with no Up next after it', () => {
    startPracticeInTap(tap(), portal, film, true);
    expect(start).toHaveBeenCalledTimes(1);
    const [piece, opts] = start.mock.calls[0];
    expect(piece).toMatchObject({
      id: 'c-1',
      kind: 'video',
      title: 'Morning flow',
      href: '/journeys/tending-the-grief/dashboard?at=morning-flow',
      durationSeconds: 1320,
    });
    expect(opts).toEqual({ queue: [], from: 'Tending the Grief' });
  });

  it('a reading opens and plays nothing', () => {
    startPracticeInTap(
      tap(),
      portal,
      { ...film, contentType: 'written' },
      true
    );
    expect(start).not.toHaveBeenCalled();
  });

  it('leaves a new tab or window to the browser, and plays nothing with no player here', () => {
    startPracticeInTap(tap({ metaKey: true }), portal, film, true);
    startPracticeInTap(tap({ button: 1 }), portal, film, true);
    startPracticeInTap(tap(), portal, film, false);
    expect(start).not.toHaveBeenCalled();
  });
});
