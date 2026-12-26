/**
 * The Front's behaviours (Codex-4mxee.12.1), mounted for real: the org's film
 * in the player (its preview, or in full when it is offered), a free piece's
 * 30-second preview, and who is looking, read only after load: signed in, the
 * ask's words change in their box and a press follows the org.
 *
 * `$app/*`, the remotes and the HLS attach are mocked; the player's code is
 * loaded ahead, as a press loads it. The world is not started here.
 */
import type { IntroFilm } from '@codex/shared-types';
import { tick } from 'svelte';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const attached: string[] = [];
const requestOrgFilm = vi.fn();
const requestFreePreview = vi.fn();
const followOrganization = vi.fn();
const invalidate = vi.fn();
const pageData: { user: { name: string; email: string } | null } = {
  user: null,
};

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/navigation', () => ({
  invalidate: (dep: string) => invalidate(dep),
  replaceState: vi.fn(),
}));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL('http://studio-alpha.lvh.me:3000/');
    },
    get data() {
      return pageData;
    },
    state: {},
  },
}));
vi.mock('$lib/remote/org.remote', () => ({
  followOrganization: (id: string) => followOrganization(id),
  requestOrgFilm: (input: unknown) => requestOrgFilm(input),
}));
vi.mock('$lib/remote/front.remote', () => ({
  requestFreePreview: (id: string) => requestFreePreview(id),
}));
vi.mock('$lib/collections', () => ({
  eq: vi.fn(),
  hydrateIfNeeded: vi.fn(),
  loadSubscriptionFromServer: vi.fn(async () => {}),
  progressCollection: {},
  subscriptionCollection: {},
  useLiveQuery: () => ({ data: [] }),
}));
vi.mock('$lib/components/VideoPlayer/hls', () => ({
  createHlsPlayer: vi.fn(async ({ src }: { src: string }) => {
    attached.push(src);
    return { hls: null, cleanup: () => {} };
  }),
}));
vi.mock('$lib/components/ui/PortalWorld/world-driver', () => ({
  startWorld: vi.fn(() => null),
}));

import { loadPlayerCore } from '$lib/components/player/load-core';
import { countsOf, personOf, pieceOf } from '$lib/front/front-data';
import { catalogueOf } from '$lib/front/front-model';
import type { FrontLoad } from '$lib/front/front-page';
import { frontPageOf } from '$lib/front/front-page';
import type { OrganizationData } from '$lib/types';
import Front from './Front.svelte';

const ORG_ID = '1a000000-0000-4000-8000-000000000001';
const CDN = 'http://localhost:4100/creator-1';
const PREVIEW = `${CDN}/hls/media-1/preview/preview.m3u8`;
const FULL = 'http://localhost:4001/api/access/orgs/x/film/hls/master.m3u8?t=1';
const PIECE_PREVIEW = `${CDN}/hls/media-2/preview/preview.m3u8`;

const FILM: IntroFilm = {
  title: 'Why we teach',
  posterUrl: `${CDN}/media-thumbnails/media-1/md.webp`,
  previewUrl: PREVIEW,
  durationSeconds: 134,
  fullFilm: false,
};

const PIECE = {
  id: '2b000000-0000-4000-8000-000000000002',
  slug: 'breath',
  title: 'Breath',
  description: null,
  contentType: 'video' as const,
  thumbnailUrl: null,
  mediaItem: {
    durationSeconds: 600,
    thumbnailUrl: null,
    hlsPreviewUrl: PIECE_PREVIEW,
  },
  readingSeconds: null,
  creator: { id: 'u1', name: 'Sam' },
  category: null,
  publishedAt: '2026-12-01T00:00:00.000Z',
  isFree: true,
};

let component: ReturnType<typeof mount> | null = null;

function org(introFilm: IntroFilm | null): OrganizationData {
  return {
    id: ORG_ID,
    slug: 'studio-alpha',
    name: 'Studio Alpha',
    description: 'We teach the long body.',
    logoUrl: null,
    introFilm,
  };
}

function load(): FrontLoad {
  // As `loadFront` sends it: the pieces mapped, the sums made from them.
  const pieces = [pieceOf(PIECE)];
  return {
    failed: [],
    pieces,
    catalogue: catalogueOf(pieces),
    counts: countsOf(null, pieces, 0),
    portals: [],
    tiers: null,
    leadTopics: null,
    leadPeople: null,
    topics: Promise.resolve([]),
    people: Promise.resolve([]),
  };
}

async function mountFront(introFilm: IntroFilm | null = FILM, visitor = false) {
  component = mount(Front, {
    target: document.body,
    props: { front: frontPageOf(org(introFilm), load()), visitor },
  });
  await tick();
  flushSync();
}

const filmButton = () =>
  document.querySelector<HTMLButtonElement>('[data-fr-film]');
const topAsk = () =>
  document.querySelector<HTMLAnchorElement>('.fr-top .fr-ask');

beforeAll(async () => {
  await loadPlayerCore();
});

beforeEach(() => {
  attached.length = 0;
  pageData.user = null;
  for (const fn of [
    requestOrgFilm,
    requestFreePreview,
    followOrganization,
    invalidate,
  ]) {
    fn.mockReset();
  }
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
});

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('the Front: the org’s film', () => {
  test('offers "Watch our film" with its length, only for a film there is to play', async () => {
    await mountFront(null);
    expect(filmButton()).toBeNull();
    if (component) unmount(component);
    component = null;

    await mountFront({ ...FILM, previewUrl: null, fullFilm: false });
    expect(filmButton()).toBeNull();
    if (component) unmount(component);
    component = null;

    await mountFront();
    expect(filmButton()?.textContent).toContain('Watch our film, 2:14');
  });

  test('plays the preview of a film not offered in full, and asks for nothing', async () => {
    await mountFront();
    filmButton()?.click();
    await vi.waitFor(() => expect(attached).toEqual([PREVIEW]));
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(requestOrgFilm).not.toHaveBeenCalled();
  });

  test('asks for the full film when it is offered, and plays it', async () => {
    requestOrgFilm.mockResolvedValue({
      playlistUrl: FULL,
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    });
    await mountFront({ ...FILM, fullFilm: true });
    filmButton()?.click();
    await vi.waitFor(() => expect(attached).toEqual([FULL]));
    expect(requestOrgFilm).toHaveBeenCalledWith({ organizationId: ORG_ID });
  });
});

describe('the Front: a free piece', () => {
  test('plays its 30-second preview, asked when it is pressed', async () => {
    requestFreePreview.mockResolvedValue({
      previewUrl: PIECE_PREVIEW,
      kind: 'video',
      durationSeconds: 30,
    });
    await mountFront(null);
    const play = document.querySelector<HTMLElement>(
      `[data-play-id="${PIECE.id}"], .fr-li__go`
    );
    play?.click();
    await vi.waitFor(() => expect(attached).toEqual([PIECE_PREVIEW]));
    expect(requestFreePreview).toHaveBeenCalledWith(PIECE.id);
  });
});

describe('the Front: who is looking, after load', () => {
  test('a visitor’s ask opens the sign-up and comes back', async () => {
    await mountFront();
    expect(document.querySelector('.fr')?.getAttribute('data-me')).toBe('new');
    expect(topAsk()?.getAttribute('href')).toBe('/register?redirect=%2F');
  });

  test('signed in, the ask says "Follow for free" and a press follows the org', async () => {
    pageData.user = { name: 'Ana', email: 'ana@example.com' };
    followOrganization.mockResolvedValue({ success: true });
    await mountFront();
    expect(document.querySelector('.fr')?.getAttribute('data-me')).toBe(
      'signed'
    );
    expect(topAsk()?.querySelector('[data-for="signed"]')?.textContent).toBe(
      'Follow for free'
    );
    expect(document.querySelector('.fr-acct__me')?.textContent).toBe('A');

    topAsk()?.click();
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalledWith('app:auth'));
    expect(followOrganization).toHaveBeenCalledWith(ORG_ID);
  });

  test('the studio preview draws it as a visitor sees it, whoever is signed in (12.3)', async () => {
    pageData.user = { name: 'Ana', email: 'ana@example.com' };
    await mountFront(FILM, true);
    expect(document.querySelector('.fr')?.getAttribute('data-me')).toBe('new');
    expect(document.querySelector('.fr-acct__me')).toBeNull();
    expect(topAsk()?.getAttribute('href')).toBe('/register?redirect=%2F');
  });
});

describe('the Front: who makes this', () => {
  it('leads to what each has made here, at an address this space has', async () => {
    const person = (name: string, username: string | null) =>
      personOf({
        id: name,
        name,
        username,
        avatarUrl: null,
        bio: 'Teaches breath.',
        contentCount: 3,
      });
    const people = [person('Luna Moss', 'luna'), person('Sam', null)];
    component = mount(Front, {
      target: document.body,
      props: {
        front: frontPageOf(org(null), {
          ...load(),
          people: Promise.resolve(people),
        }),
      },
    });
    await vi.waitFor(() =>
      expect(
        [...document.querySelectorAll('.fr-person')].map((link) =>
          link.getAttribute('href')
        )
      ).toEqual(['/explore?creator=luna', '/creators'])
    );
  });
});
