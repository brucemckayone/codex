/**
 * Your portal's stages press (Codex-4mxee.10.6; prototype H, kit/portal.js
 * `pathCard` and `stageRows`, app.js's `data-pt-stage`): a stage is a button;
 * pressed, its practices open under the card, each with its verb and a link
 * into the portal; pressed again, or another pressed, it closes or moves.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import { portalPathOf } from '$lib/for-you/portal-path';
import type { ForYouPortal } from '$lib/for-you/types';
import type { CourseDashboardData } from '$lib/journeys/types';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));

import ForYouPortalPath from './ForYouPortalPath.svelte';

type Practice = CourseDashboardData['stages'][number]['practices'][number];
const practice = (
  id: string,
  sortOrder: number,
  over: Partial<Practice> = {}
): Practice =>
  ({
    contentId: id,
    slug: `${id}-slug`,
    title: `Practice ${id}`,
    contentType: 'audio',
    durationSeconds: 840,
    thumbnailUrl: null,
    sortOrder,
    ...over,
  }) as Practice;

const dashboard = {
  course: { id: 'c1', slug: 'bone-deep', title: 'Bone Deep' },
  stages: [
    {
      id: 's1',
      name: 'Arriving',
      gloss: 'Come as you are.',
      sortOrder: 1,
      practices: [
        practice('a', 0),
        practice('b', 1, {
          contentType: 'written',
          durationSeconds: null,
          readingSeconds: 240,
        }),
      ],
    },
    {
      id: 's2',
      name: 'Listening',
      gloss: null,
      sortOrder: 2,
      practices: [practice('c', 0), practice('d', 1, { contentType: 'video' })],
    },
  ],
  completions: [
    {
      contentId: 'a',
      completedAt: '2026-12-10T00:00:00.000Z',
      source: 'manual',
    },
  ],
} as unknown as CourseDashboardData;

const card = {
  pageId: 'p1',
  slug: 'bone-deep',
  title: 'Bone Deep',
  kicker: null,
  tagline: null,
  courseId: 'c1',
  courseSlug: 'bone-deep',
  priceCents: null,
  stageCount: 2,
  practiceCount: 4,
  featured: false,
  coverImageUrl: null,
  completedPractices: 1,
  totalPractices: 4,
  percent: 25,
  status: 'in-progress',
  enrolledAt: '2026-12-01T00:00:00.000Z',
  lastActivityAt: null,
  completedAt: null,
  path: portalPathOf(dashboard),
} as unknown as ForYouPortal;

let host: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (host) unmount(host);
  host = null;
  document.body.innerHTML = '';
});

const stageButtons = () => [
  ...document.querySelectorAll<HTMLButtonElement>('button.pp__stage'),
];
const openBox = () => document.querySelector<HTMLElement>('.pp__open');
const rows = () => [
  ...document.querySelectorAll<HTMLAnchorElement>('.psr__row'),
];

describe('ForYouPortalPath stages', () => {
  test('each stage is a button, closed at first', () => {
    host = mount(ForYouPortalPath, {
      target: document.body,
      props: { card, href: '/journeys/bone-deep' },
    });
    flushSync();
    expect(stageButtons()).toHaveLength(2);
    expect(
      stageButtons().every((b) => b.getAttribute('aria-expanded') === 'false')
    ).toBe(true);
    expect(openBox()?.hidden).toBe(true);
    expect(rows()).toHaveLength(0);
  });

  test('a stage pressed opens its practices under the card, each with its verb', () => {
    host = mount(ForYouPortalPath, {
      target: document.body,
      props: { card, href: '/journeys/bone-deep' },
    });
    flushSync();
    const [first] = stageButtons();
    first.click();
    flushSync();
    expect(first.getAttribute('aria-expanded')).toBe('true');
    expect(first.getAttribute('aria-controls')).toBe(openBox()?.id);
    expect(openBox()?.hidden).toBe(false);
    expect(openBox()?.textContent).toContain(
      'Stage I, Arriving · Come as you are.'
    );
    expect(
      rows().map((r) => [
        r.dataset.s,
        r.querySelector('.psr__go')?.textContent?.trim(),
      ])
    ).toEqual([
      ['done', 'Again'],
      ['next', 'Read'],
    ]);
    // Each opens inside the portal.
    expect(rows().map((r) => r.getAttribute('href'))).toEqual([
      '/journeys/bone-deep/dashboard?at=a-slug',
      '/journeys/bone-deep/dashboard?at=b-slug',
    ]);
    // Kind and length, an article by its reading time.
    expect(rows()[1].textContent).toContain('Article · 4 min');
  });

  test('another stage pressed moves the list; pressed again, it closes', () => {
    host = mount(ForYouPortalPath, {
      target: document.body,
      props: { card, href: '/journeys/bone-deep' },
    });
    flushSync();
    const [first, second] = stageButtons();
    first.click();
    flushSync();
    second.click();
    flushSync();
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(second.getAttribute('aria-expanded')).toBe('true');
    expect(
      rows().map((r) => [
        r.dataset.s,
        r.querySelector('.psr__go')?.textContent?.trim(),
      ])
    ).toEqual([
      ['later', 'Open'],
      ['later', 'Open'],
    ]);
    // Still to come: its number on the whole path.
    expect(rows()[0].querySelector('.psr__mark')?.textContent?.trim()).toBe(
      '3'
    );
    second.click();
    flushSync();
    expect(second.getAttribute('aria-expanded')).toBe('false');
    expect(openBox()?.hidden).toBe(true);
    expect(rows()).toHaveLength(0);
  });
});

describe('ForYouPortalPath with no stages read', () => {
  const words = (over: Partial<ForYouPortal>) => {
    host = mount(ForYouPortalPath, {
      target: document.body,
      props: {
        card: { ...card, path: null, ...over },
        href: '/journeys/bone-deep',
      },
    });
    flushSync();
    return document.querySelector('.pp__words')?.textContent ?? '';
  };

  test('still says how big the portal is', () => {
    expect(words({})).toContain('2 stages · 4 practices');
  });

  test('says why, when the read failed or the portal no longer opens', () => {
    expect(words({ noPath: 'failed' })).toContain('stages couldn’t load');
    if (host) unmount(host);
    document.body.innerHTML = '';
    expect(words({ noPath: 'closed' })).toContain('isn’t open to you');
  });
});
