// @vitest-environment node
/**
 * Watch, Listen, Read and Browse are local-first places (Codex-4mxee.10.9):
 * they have NO server load, so a move to them asks the server nothing
 * (SvelteKit fetches a route's data only for a server load that must run).
 * A server load added back to one of them fails here, before the move test
 * (`e2e/org/moves.spec.ts`) has to catch it in a browser.
 *
 * Their loads still send a visitor to Explore, draw from the sets the frame
 * brought, and ask for the sets once only when the browser holds none.
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ browser: false }));
vi.mock('$app/environment', () => ({
  get browser() {
    return env.browser;
  },
  dev: false,
}));
/*
  A small copy that keeps what it takes, part by part, as the real one does
  (the frame brings the parts a place draws and streams the rest, part
  10.10's follow-up): a place's load waits for the PARTS it draws.
*/
type Held = Record<'catalogue' | 'activity', Record<string, unknown>> & {
  standing?: unknown;
};
const copy = vi.hoisted(() => ({
  held: null as Held | null,
  has: vi.fn(() => false),
  holds: vi.fn(),
  sets: vi.fn(),
  refresh: vi.fn(async () => true),
  take: vi.fn(),
}));
function keepWhatIsTaken() {
  copy.held = null;
  copy.sets.mockImplementation(() => copy.held);
  copy.take.mockImplementation((sets: Partial<Held>) => {
    const held: Held = copy.held ?? { catalogue: {}, activity: {} };
    copy.held = {
      catalogue: { ...held.catalogue, ...sets.catalogue },
      activity: { ...held.activity, ...sets.activity },
      standing: sets.standing ?? held.standing,
    };
  });
  copy.holds.mockImplementation((_: string, part: string) => {
    const held = copy.held;
    if (!held) return false;
    if (part === 'standing') return held.standing !== undefined;
    return (
      held.catalogue[part] !== undefined || held.activity[part] !== undefined
    );
  });
}
vi.mock('$lib/org-copy/org-copy.svelte', () => ({ orgCopy: copy }));

import { LOCAL_FIRST_ROUTES } from '$lib/org-copy/places';
import { load as kindLoad } from '../[kind=kind]/+page';
import { load as browseLoad } from '../browse/+page';
import { load as libraryLoad } from '../library/+page';
import { load as newLoad } from '../new/+page';
import { load as portalsLoad } from '../portals/+page';
import { load as topicLoad } from '../topics/[topicSlug]/+page';
import { load as youLoad } from '../you/+page';

const here = dirname(fileURLToPath(import.meta.url));
const ORG = { id: 'org-1', slug: 'bones', name: 'Bones' };
const NONE = { ok: true as const, pieces: [], total: 0, capped: false };
const SETS = {
  orgId: ORG.id,
  at: 1,
  catalogue: {
    kinds: {
      video: NONE,
      audio: { ...NONE, total: 2 },
      written: { ...NONE, total: 1 },
    },
    topics: { ok: true as const, value: [] },
  },
  standing: { ok: false as const },
};

function event(
  kind: string,
  parentData: Record<string, unknown>,
  routeId = '/_org/[slug]/(space)/[kind=kind]'
) {
  return {
    params: { slug: ORG.slug, kind },
    route: { id: routeId },
    url: new URL('http://bones.lvh.me:3000/library'),
    parent: vi.fn(async () => ({
      org: ORG,
      inside: true,
      sets: SETS,
      setsLater: null,
      lastKind: null,
      user: { id: 'user-1' },
      ...parentData,
    })),
    setHeaders: vi.fn(),
  };
}

async function redirectOf(run: () => unknown) {
  try {
    await run();
  } catch (err) {
    if (isRedirect(err)) return err.location;
    throw err;
  }
  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  keepWhatIsTaken();
  env.browser = false;
});

describe('local-first places have no server load', () => {
  // Every route the frame waits on the sets for (`$lib/org-copy/places`).
  const routes = LOCAL_FIRST_ROUTES.map((id) =>
    id.replace('/_org/[slug]/(space)', '').replace(/^\//, '')
  );
  it('lists the places this part moved', () => {
    expect(routes).toEqual(expect.arrayContaining(['[kind=kind]', 'browse']));
  });
  it.each(routes)('%s has no +page.server.ts', (route) => {
    expect(existsSync(join(here, '..', route, '+page.ts'))).toBe(true);
    expect(existsSync(join(here, '..', route, '+page.server.ts'))).toBe(false);
  });
});

describe('a kind view', () => {
  it('sends a visitor to Explore with the same kind', async () => {
    const run = (kind: string) => () =>
      kindLoad(event(kind, { inside: false }) as never);
    expect(await redirectOf(run('watch'))).toBe('/explore?type=video');
    expect(await redirectOf(run('listen'))).toBe('/explore?type=audio');
    expect(await redirectOf(run('read'))).toBe('/explore?type=written');
  });

  it('draws from the sets the frame brought, asking nothing, and is never shared-cached', async () => {
    const e = event('listen', {});
    env.browser = true;
    // `drawn` is a look's own page: null here, so today's is drawn.
    expect(await kindLoad(e as never)).toEqual({ kind: 'listen', drawn: null });
    expect(copy.refresh).not.toHaveBeenCalled();
    expect(e.setHeaders).toHaveBeenCalledWith({
      'Cache-Control': 'private, no-cache',
    });
  });

  it('asks for the sets once only when the browser holds none and the frame brought none', async () => {
    env.browser = true;
    await kindLoad(event('watch', { sets: null }) as never);
    expect(copy.refresh).toHaveBeenCalledWith({ id: ORG.id, slug: ORG.slug }, [
      'catalogue',
      'standing',
    ]);
    copy.refresh.mockClear();
    copy.holds.mockReturnValue(true);
    await kindLoad(event('watch', { sets: null }) as never);
    expect(copy.refresh).not.toHaveBeenCalled();
  });

  it('waits for the sets the first page is still streaming, rather than asking again', async () => {
    env.browser = true;
    await kindLoad(
      event('watch', { sets: null, setsLater: Promise.resolve(SETS) }) as never
    );
    expect(copy.take).toHaveBeenCalledWith(SETS);
    expect(copy.refresh).not.toHaveBeenCalled();
  });
});

describe('Browse', () => {
  it('is Explore for a visitor', async () => {
    expect(
      await redirectOf(() => browseLoad(event('', { inside: false }) as never))
    ).toBe('/explore');
  });

  it('opens from the sets the first page is still streaming', async () => {
    env.browser = true;
    vi.stubGlobal('document', { cookie: '' });
    const streamed = {
      ...SETS,
      catalogue: {
        ...SETS.catalogue,
        kinds: { ...SETS.catalogue.kinds, audio: NONE },
      },
    };
    expect(
      await redirectOf(() =>
        browseLoad(
          event('', {
            sets: null,
            setsLater: Promise.resolve(streamed),
          }) as never
        )
      )
    ).toBe('/read');
    vi.unstubAllGlobals();
  });

  it('opens the last kind the frame read, else the first with pieces, with no request', async () => {
    expect(await redirectOf(() => browseLoad(event('', {}) as never))).toBe(
      '/listen'
    );
    expect(
      await redirectOf(() =>
        browseLoad(event('', { lastKind: 'read' }) as never)
      )
    ).toBe('/read');
  });
});

/**
 * The places part 10.10 moves, one at a time: each draws from the sets, asks
 * nothing on a move, and asks for a set only when neither the browser nor
 * the frame holds it.
 */
const OUTSIDE = { inside: false };
describe.each([
  [
    'Portals',
    '/_org/[slug]/(space)/portals',
    portalsLoad,
    '/',
    ['catalogue'],
    OUTSIDE,
  ],
  [
    'You',
    '/_org/[slug]/(space)/you',
    youLoad,
    '/',
    ['catalogue', 'standing'],
    OUTSIDE,
  ],
  [
    'New since',
    '/_org/[slug]/(space)/new',
    newLoad,
    '/',
    ['catalogue', 'standing', 'activity'],
    OUTSIDE,
  ],
  [
    'Your library',
    '/_org/[slug]/(space)/library',
    libraryLoad,
    '/login?redirect=%2Flibrary',
    ['catalogue', 'activity'],
    // The page is yours or nothing: anyone signed in, inside or not.
    { user: null },
  ],
] as const)('%s', (_, routeId, load, visitorTo, drawn, visitor) => {
  const run = (parentData: Record<string, unknown>) =>
    load(event('', parentData, routeId) as never);

  it('sends a visitor where it sent them before', async () => {
    expect(await redirectOf(() => run(visitor))).toBe(visitorTo);
  });

  it('on a move, draws from the copy and asks nothing; it is never shared-cached', async () => {
    env.browser = true;
    copy.holds.mockReturnValue(true);
    const e = event('', {}, routeId);
    expect(await load(e as never)).toMatchObject({});
    expect(copy.refresh).not.toHaveBeenCalled();
    expect(e.setHeaders).toHaveBeenCalledWith({
      'Cache-Control': 'private, no-cache',
    });
  });

  it('waits for the sets the first page is still streaming, rather than asking again', async () => {
    env.browser = true;
    // The stream brings every part this place draws.
    let held = false;
    copy.holds.mockImplementation(() => held);
    copy.take.mockImplementation(() => {
      held = true;
    });
    await run({ sets: null, setsLater: Promise.resolve(SETS) });
    expect(copy.take).toHaveBeenCalledWith(SETS);
    expect(copy.refresh).not.toHaveBeenCalled();
  });

  it('asks once, for the sets its first page draws, only when nothing holds them', async () => {
    env.browser = true;
    await run({ sets: null, setsLater: null });
    expect(copy.refresh).toHaveBeenCalledWith(
      { id: ORG.id, slug: ORG.slug },
      drawn
    );
  });
});

describe('a topic', () => {
  const TOPICS = {
    ...SETS,
    catalogue: {
      ...SETS.catalogue,
      topics: {
        ok: true as const,
        value: [{ id: 't1', slug: 'healing', name: 'Healing' }],
      },
    },
  };
  const topicEvent = (
    slug: string,
    parentData: Record<string, unknown> = {}
  ) => ({
    ...event(
      '',
      { sets: TOPICS, ...parentData },
      '/_org/[slug]/(space)/topics/[topicSlug]'
    ),
    params: { slug: ORG.slug, topicSlug: slug },
  });
  async function statusOf(run: () => unknown) {
    try {
      await run();
    } catch (err) {
      if (isHttpError(err)) return err.status;
      throw err;
    }
    return null;
  }

  it('sends a visitor to Explore with the same topic', async () => {
    expect(
      await redirectOf(() =>
        topicLoad(topicEvent('healing', { inside: false }) as never)
      )
    ).toBe('/explore?category=healing');
  });

  it('is a 404 for an unknown topic, and for a slug no topic can have', async () => {
    expect(await statusOf(() => topicLoad(topicEvent('grief') as never))).toBe(
      404
    );
    expect(await statusOf(() => topicLoad(topicEvent('a b/c') as never))).toBe(
      404
    );
  });

  it('is a 503, not a 404, when the topics could not be read', async () => {
    const failed = {
      ...TOPICS,
      catalogue: { ...TOPICS.catalogue, topics: { ok: false } },
    };
    expect(
      await statusOf(() =>
        topicLoad(topicEvent('healing', { sets: failed }) as never)
      )
    ).toBe(503);
  });

  it('draws a known topic from the sets, asking nothing on a move', async () => {
    env.browser = true;
    copy.holds.mockReturnValue(true);
    copy.sets.mockReturnValueOnce(TOPICS as never);
    expect(await topicLoad(topicEvent('healing') as never)).toEqual({
      slug: 'healing',
      drawn: null,
    });
    expect(copy.refresh).not.toHaveBeenCalled();
  });

  // Part 10.10's follow-up: a set held in part waits only for the part a
  // place lacks.
  it('a move from a place that drew only some parts waits for the rest of its own', async () => {
    env.browser = true;
    // The first page was Your library: the topics and your portals.
    copy.take({
      orgId: ORG.id,
      at: 1,
      catalogue: { topics: TOPICS.catalogue.topics },
    });
    await topicLoad(
      topicEvent('healing', {
        sets: {
          orgId: ORG.id,
          at: 1,
          catalogue: { topics: TOPICS.catalogue.topics },
        },
        setsLater: Promise.resolve(TOPICS),
      }) as never
    );
    expect(copy.take).toHaveBeenCalledWith(TOPICS);
    // Still no portals, people or what you have under way: asked once.
    expect(copy.refresh).toHaveBeenCalledWith({ id: ORG.id, slug: ORG.slug }, [
      'catalogue',
      'activity',
    ]);
  });
});
