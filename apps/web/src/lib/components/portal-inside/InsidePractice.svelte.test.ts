/**
 * A practice on the path that does not open to this person says why, and does
 * not offer to ask again. It can still be marked as done, so nobody is stuck.
 */
import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CourseDashboardData } from '$lib/journeys/types';
import { insidePathOf } from '$lib/portals/inside/model';
import type { InsidePracticePart } from '$lib/portals/inside/types';
import { mount, unmount } from '$tests/utils/component-test-utils.svelte';

vi.mock('$lib/components/player/global-player.svelte', () => ({
  player: { started: false, paused: true, piece: null, time: 0, duration: 0 },
  hasPlayerHost: () => true,
}));
vi.mock('$lib/components/player/PlayerStage.svelte', () => ({
  default: () => {},
}));
vi.mock('$lib/components/membership/PayLine.svelte', () => ({
  default: () => {},
}));

const { default: InsidePractice } = await import('./InsidePractice.svelte');

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
});

const KINDS = {
  film: 'video',
  recording: 'audio',
  reading: 'written',
} as const;

/** One practice of this kind, next on its path, with this said of it. */
function open(noun: keyof typeof KINDS, over: Partial<InsidePracticePart>) {
  const dashboard: CourseDashboardData = {
    course: {
      id: 'c1',
      slug: 'bone-deep',
      title: 'Bone Deep',
      organizationSlug: 'space',
      lede: null,
    },
    enrollment: {
      courseId: 'c1',
      enrolledAt: '2026-12-01T00:00:00Z',
      lastActivityAt: null,
      completedAt: null,
    },
    stages: [
      {
        id: 's1',
        name: 'Arriving',
        gloss: null,
        sortOrder: 1,
        practices: [
          {
            contentId: 'x',
            slug: 'x',
            title: 'The one',
            contentType: KINDS[noun],
            durationSeconds: 600,
            readingSeconds: 300,
            thumbnailUrl: null,
            sortOrder: 0,
          },
        ],
      },
    ],
    completions: [],
  };
  component = mount(InsidePractice, {
    target: document.body,
    props: {
      path: insidePathOf(dashboard, new Set()),
      n: 0,
      part: null,
      back: null,
      title: 'Bone Deep',
      selfHref: '/x',
      read: {
        ok: true,
        value: {
          contentId: 'x',
          streamingUrl: null,
          waveformUrl: null,
          bodyHtml: null,
          bodyUnavailable: false,
          initialProgressSeconds: 0,
          ...over,
        },
      },
      just: null,
      orgId: 'o1',
      byMembership: false,
      hrefOf: () => '/x',
      onGo: vi.fn(),
      onDone: vi.fn(),
      onUndo: vi.fn(),
      onRetry: vi.fn(),
    },
  });
  flushSync();
  const note = document.querySelector('.ins-unread');
  return {
    says: note?.textContent?.trim(),
    asksAgain: !!note?.querySelector('button'),
    done: document.querySelector<HTMLButtonElement>('[data-ins="done:0"]'),
  };
}

describe('a practice that does not open', () => {
  it.each([
    'film',
    'recording',
    'reading',
  ] as const)('a %s for the team says so, and can be marked as done', (noun) => {
    const { says, asksAgain, done } = open(noun, { shut: 'team' });
    expect(says).toBe(
      `This ${noun} is for the team. You can go on without it.`
    );
    expect(asksAgain).toBe(false);
    expect(done?.disabled).toBe(false);
    // Never "I have read it" of what they could not read.
    expect(done?.textContent?.trim()).toBe('Mark as done');
  });

  it.each([
    'film',
    'recording',
  ] as const)('a %s with no file yet says it is not ready', (noun) => {
    const { says, asksAgain } = open(noun, { shut: 'notReady' });
    expect(says).toBe(`This ${noun} is not ready yet.`);
    expect(asksAgain).toBe(false);
  });

  it('a reading with nothing in it still says that', () => {
    const { says, done } = open('reading', {});
    expect(says).toBe('This reading has no words yet.');
    expect(done?.textContent?.trim()).toBe('I have read it: mark as done');
  });
});
