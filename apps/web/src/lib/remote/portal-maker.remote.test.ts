// @vitest-environment node

/**
 * The portal maker's requests, on their way to the worker and back: in which
 * space, what is sent, and a refusal that comes back as an answer.
 */
import type { PortalDoc } from '@codex/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$lib/observability', () => ({
  logger: {
    startTimer: vi.fn(() => ({ end: vi.fn() })),
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}));
vi.mock('$lib/server/api', async () => vi.importActual('$lib/server/api'));

const host = vi.hoisted(() => ({ url: '' }));
vi.mock('$app/server', () => {
  const remote =
    (type: string) =>
    (...args: unknown[]) => {
      const [schema, run] = args as [
        { parse(input: unknown): unknown },
        (input: unknown) => Promise<unknown>,
      ];
      return Object.assign(
        async (input?: unknown) => run(schema.parse(input)),
        { __: { type, id: '', name: '' } }
      );
    };
  return {
    command: remote('command'),
    query: remote('query'),
    getRequestEvent: () => ({
      platform: { env: {} },
      cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
      url: new URL(host.url),
      locals: {},
    }),
  };
});

const maker = await import('./portal-maker.remote');

const SPACE = '33333333-3333-4333-8333-333333333333';
const PORTAL = '44444444-4444-4444-8444-444444444444';
const STAGE = '55555555-5555-4555-8555-555555555555';
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const doc: PortalDoc = {
  title: 'Bone deep',
  line: '',
  forYou: '',
  after: [],
  needs: '',
  guide: { name: '', role: '', words: '', picture: null },
  voices: [],
  faq: [],
  off: [],
  page: null,
  choices: {},
  cover: null,
  firstPicture: null,
  film: null,
  searchWords: { title: '', line: '' },
  stages: [
    {
      id: STAGE,
      name: 'One',
      gloss: '',
      about: '',
      picture: null,
      practices: [],
    },
  ],
  price: { once: 900, monthly: null, yearly: null, memberships: [] },
  payWords: { ways: {}, best: null, note: '' },
  ours: [],
  oldWords: [],
};
const oldPage = {
  wasPublic: true,
  title: 'Bone deep',
  sections: [
    {
      id: 'h',
      type: 'hero',
      enabled: true,
      props: { eyebrow: 'For the tired', body: 'Ten nights by the river.' },
    },
  ],
  design: { style: 'bold' },
  seo: null,
  kicker: null,
  lede: null,
  guide: { name: '', bio: null, quote: null, picture: null },
  voices: [],
  cover: null,
  firstPicture: null,
  intro: null,
  clip: null,
  reel: null,
  stages: doc.stages,
  price: doc.price,
};
const stored = { id: PORTAL, rev: 0, draft: null, live: null, oldPage };

interface Sent {
  method: string;
  path: string;
  worker: 'content' | 'ecom';
  query: Record<string, string>;
  body: unknown;
}
let sent: Sent[] = [];
let space: Record<string, unknown> = {};
/** What the worker answers each request in turn; the space is always found. */
function answers(...all: [status: number, body: unknown][]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const json = (status: number, body: unknown) =>
        new Response(status === 204 ? null : JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json' },
        });
      if (!/^(?:\/api)?\/studio\/portals/.test(url.pathname))
        return json(200, { data: { id: SPACE, slug: 'space', ...space } });
      const [status, body] = all[Math.min(sent.length, all.length - 1)] ?? [
        500,
        {},
      ];
      sent.push({
        method: init?.method ?? 'GET',
        path: url.pathname.replace(/^(?:\/api)?\/studio\/portals/, ''),
        // Publishing alone is the worker's that will set prices.
        worker: url.pathname.startsWith('/api') ? 'content' : 'ecom',
        query: Object.fromEntries(url.searchParams),
        body:
          typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body,
      });
      return json(status, body);
    })
  );
}
const refusal = (message: string, details?: unknown, code = 'X') => ({
  error: { code, message, details },
});

beforeEach(() => {
  sent = [];
  space = {};
  host.url = 'http://space.lvh.me:3000/studio';
});
afterEach(() => vi.unstubAllGlobals());

const page = { items: [{ id: PORTAL }], pagination: { total: 7 } };
const id = PORTAL;

describe.each([
  [
    'the list',
    () => maker.listPortals(2),
    [200, page],
    { method: 'GET', path: '', query: { page: '2' } },
    { portals: page.items, total: 7 },
  ],
  [
    'earnings',
    () => maker.readPortalEarnings('90d'),
    [200, { data: [{ id }] }],
    { path: '/earnings', query: { period: '90d' } },
    [{ id }],
  ],
  [
    'a new one',
    () => maker.makePortal(' Bone '),
    [201, { data: { id, slug: 'bone', rev: 1 } }],
    { method: 'POST', path: '', body: { title: 'Bone' } },
    { ok: true, id, slug: 'bone', rev: 1 },
  ],
  [
    'a save',
    () => maker.savePortalDraft({ id, rev: 3, doc, changes: 2 }),
    [200, { data: { rev: 4, savedAt: 't' } }],
    { method: 'PUT', path: `/${id}/draft`, body: { rev: 3, doc, changes: 2 } },
    { ok: true, rev: 4, savedAt: 't' },
  ],
  [
    'its address',
    () => maker.changePortalAddress({ id, slug: 'bone' }),
    [200, { data: { slug: 'bone' } }],
    { method: 'PUT', path: `/${id}/address`, body: { slug: 'bone' } },
    { ok: true, slug: 'bone' },
  ],
  [
    'off sale',
    () => maker.setPortalSale({ id, on: false }),
    [200, { data: { state: 'off', pageUp: true } }],
    { method: 'PUT', path: `/${id}/sale`, body: { on: false } },
    { ok: true, state: 'off', pageUp: true },
  ],
  [
    'on the landing page',
    () => maker.setPortalOnFront({ id, on: true }),
    [200, { data: { onFront: true } }],
    { method: 'PUT', path: `/${id}/front`, body: { on: true } },
    { ok: true, onFront: true },
  ],
  [
    'the people',
    () => maker.readPortalPeople({ id, period: 'all' }),
    [200, { data: { inside: 3 } }],
    { path: `/${id}/people`, query: { period: 'all' } },
    { ok: true, people: { inside: 3 } },
  ],
  [
    'the pieces',
    () =>
      maker.findPortalPieces({
        q: ' salt ',
        kind: 'audio',
        unused: true,
        page: 1,
      }),
    [200, page],
    {
      path: '/pieces',
      query: { q: 'salt', kind: 'audio', unused: 'true', page: '1' },
    },
    { ok: true, pieces: page.items, total: 7 },
  ],
  [
    'every piece',
    () =>
      maker.findPortalPieces({ q: ' ', kind: null, unused: false, page: 1 }),
    [200, page],
    { query: { unused: 'false', page: '1' } },
    { ok: true, pieces: page.items, total: 7 },
  ],
] as [
  string,
  () => Promise<unknown>,
  [number, unknown],
  Partial<Sent>,
  unknown,
][])('%s', (_, ask, answer, wanted, given) => {
  it('is asked in this space, and answered in the maker’s own shape', async () => {
    answers(answer);
    expect(await ask()).toEqual(given);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      ...wanted,
      query: { ...wanted.query, organizationId: SPACE },
    });
    if (wanted.query)
      expect(Object.keys(sent[0]?.query ?? {}).sort()).toEqual(
        [...Object.keys(wanted.query), 'organizationId'].sort()
      );
  });

  it('throws when it can’t be answered', async () => {
    answers([500, refusal('An unexpected error occurred')]);
    await expect(ask()).rejects.toMatchObject({ status: 500 });
  });
});

describe('a refusal', () => {
  it('is an answer, in the server’s own words', async () => {
    const words = '“Salt” has this address already';
    answers([409, refusal(words)]);
    expect(await maker.changePortalAddress({ id, slug: 'salt' })).toEqual({
      ok: false,
      message: words,
    });
  });

  it('by the worker’s schema says what is wrong, and not only that it is', async () => {
    const message = 'Use small letters, numbers and single hyphens';
    answers([
      400,
      refusal('Invalid request data', {
        details: [{ path: 'body.slug', message }],
      }),
    ]);
    expect(await maker.changePortalAddress({ id, slug: 'Salt!' })).toEqual({
      ok: false,
      message,
    });
  });

  it.each([
    [
      'text',
      { forYou: 'a'.repeat(16_385) },
      'One of the texts here is longer than can be saved',
    ],
    [
      'document',
      { ours: Array.from({ length: 20 }, () => 'a'.repeat(16_000)) },
      'This portal holds more words than can be saved',
    ],
  ])('of a %s that is too long says so, and is not sent', async (_, over, message) => {
    answers([200, {}]);
    expect(
      await maker.savePortalDraft({
        id,
        rev: 3,
        doc: { ...doc, ...over },
        changes: 1,
      })
    ).toEqual({ ok: false, message });
    expect(sent).toEqual([]);
  });

  it('of a save that came too late says who was first', async () => {
    const stale = {
      rev: 5,
      did: 'published',
      by: 'Somebody',
      at: '2026-12-26T10:00:00.000Z',
    };
    answers([412, refusal('This portal was changed somewhere else', stale)]);
    expect(
      await maker.savePortalDraft({ id, rev: 3, doc, changes: 1 })
    ).toEqual({ ok: false, stale });
    sent = [];
    expect(await maker.discardPortalDraft({ id, rev: 3 })).toEqual({
      ok: false,
      stale,
    });
    // Any other refusal of it is as every other.
    sent = [];
    answers([409, refusal('Both are public')]);
    expect(
      await maker.savePortalDraft({ id, rev: 3, doc, changes: 1 })
    ).toEqual({ ok: false, message: 'Both are public' });
  });
});

describe('a publish', () => {
  const asked = { id, rev: 3, liveRev: 'm' };
  const live = { ...stored, rev: 4, oldPage: null, live: doc, liveRev: 'n' };

  it('goes to the worker that sets prices, and the portal is opened after it', async () => {
    const notice = { people: 2, from: '2027-01-27T00:00:00.000Z' };
    const { oldPage: _, ...shown } = live;
    answers([200, { data: { notice } }], [200, { data: live }]);
    expect(await maker.publishPortal(asked)).toEqual({
      ok: true,
      portal: { ...shown, notice, oldParts: null, oldLine: null },
    });
    expect(sent).toMatchObject([
      {
        method: 'POST',
        worker: 'ecom',
        path: `/${id}/publish`,
        query: { organizationId: SPACE },
        body: { rev: 3, liveRev: 'm' },
      },
      { method: 'GET', worker: 'content', path: `/${id}` },
    ]);
  });

  it.each<[string, [number, unknown], object]>([
    [
      'who was first',
      [412, refusal('Changed', { rev: 5, did: 'saved', by: null, at: 't' })],
      { stale: { rev: 5, did: 'saved', by: null, at: 't' } },
    ],
    [
      'what is missing',
      [422, refusal('Needs', { needs: ['name', 'plan'] })],
      { needs: ['name', 'plan'] },
    ],
    [
      'anything else, in words',
      [409, refusal('There is nothing to publish')],
      { message: 'There is nothing to publish' },
    ],
    [
      'that it failed, where nothing was done',
      [503, refusal('Nothing was changed.', undefined, 'PORTAL_NOT_PUBLISHED')],
      { message: 'Nothing was changed.' },
    ],
  ])('that is refused says %s', async (_, answer, said) => {
    answers(answer);
    expect(await maker.publishPortal(asked)).toEqual({ ok: false, ...said });
    expect(sent).toHaveLength(1);
  });

  it('over another portal than was looked at gives it back as it is now', async () => {
    answers(
      [412, refusal('Changed since', { liveRev: 'o' })],
      [200, { data: { ...stored, liveRev: 'o' } }]
    );
    expect(await maker.publishPortal(asked)).toMatchObject({
      ok: false,
      reopened: { id, liveRev: 'o', live: { title: 'Bone deep' } },
    });
  });

  it('that nobody can answer for is thrown, and never called refused', async () => {
    for (const status of [500, 502, 503, 408]) {
      sent = [];
      answers([status, refusal('Down')]);
      await expect(maker.publishPortal(asked)).rejects.toMatchObject({
        status,
      });
    }
    // It is live, and can't be opened, whatever the reason: a refusal would say
    // that nothing was published.
    for (const status of [500, 429, 404, 403]) {
      sent = [];
      answers([200, { data: { notice: null } }], [status, refusal('Down')]);
      await expect(maker.publishPortal(asked)).rejects.toMatchObject({
        status,
      });
    }
  });
});

describe('what is done at once', () => {
  it('back on sale is refused with what it needs', async () => {
    answers([422, refusal('Needs', { needs: ['payouts'] })]);
    expect(await maker.setPortalSale({ id, on: true })).toEqual({
      ok: false,
      needs: ['payouts'],
    });
  });

  it('a delete is done, or is refused with who has it', async () => {
    answers([204, null]);
    expect(await maker.deletePortal({ id })).toEqual({ ok: true });
    expect(sent[0]).toMatchObject({ method: 'DELETE', path: `/${id}` });
    const inUse = {
      inside: { bought: 2, given: 0, monthly: 0, members: 0 },
      payers: { monthly: 0, yearly: 0 },
      checkout: false,
    };
    sent = [];
    answers([409, refusal('Somebody has it', inUse)]);
    expect(await maker.deletePortal({ id })).toEqual({
      ok: false,
      message: 'Somebody has it',
      inUse,
    });
    sent = [];
    answers([409, refusal('A copy shares it')]);
    expect(await maker.deletePortal({ id })).toEqual({
      ok: false,
      message: 'A copy shares it',
    });
  });
});

describe('a portal opened', () => {
  it('has its old page as visitors have it, by the look of the space', async () => {
    answers([200, { data: stored }]);
    expect(await maker.openPortal(id)).toMatchObject({
      id,
      draft: null,
      live: { line: 'Ten nights by the river.', forYou: '' },
      oldParts: ['hero', 'curriculum', 'pricing'],
    });
    space = {
      slug: 'of-blood-and-bones',
      brandFineTune: {
        tokenOverrides: JSON.stringify({ 'org-look': 'drawn' }),
      },
    };
    host.url = 'http://of-blood-and-bones.lvh.me:3000/studio';
    expect(await maker.openPortal(id)).toMatchObject({
      live: { line: 'For the tired', forYou: 'Ten nights by the river.' },
      oldParts: null,
    });
  });

  it('is null when there is none, and throws when nobody can say', async () => {
    answers([404, refusal('Portal not found')]);
    expect(await maker.openPortal(id)).toBeNull();
    answers([503, refusal('Down')]);
    sent = [];
    await expect(maker.openPortal(id)).rejects.toMatchObject({ status: 503 });
  });

  it('goes back to what people have when the draft is thrown away', async () => {
    answers([200, { data: { ...stored, rev: 5 } }]);
    expect(await maker.discardPortalDraft({ id, rev: 4 })).toMatchObject({
      ok: true,
      portal: { rev: 5, draft: null, live: { title: 'Bone deep' } },
    });
    expect(sent[0]).toMatchObject({
      method: 'DELETE',
      path: `/${id}/draft`,
      query: { rev: '4' },
    });
  });

  it('is copied from what is being written, by a request of its own', async () => {
    answers(
      [200, { data: { ...stored, draft: { ...doc, line: 'As I write it' } } }],
      [201, { data: { id: STAGE, slug: 'bone-deep-copy', rev: 1 } }]
    );
    expect(await maker.copyPortal(id)).toMatchObject({ ok: true, id: STAGE });
    expect(sent.map(({ method }) => method)).toEqual(['GET', 'POST']);
    const { doc: copy } = sent[1]?.body as { doc: PortalDoc };
    expect(copy).toMatchObject({
      title: 'Bone deep (copy)',
      line: 'As I write it',
      price: { once: null },
    });
    expect(copy.stages[0]?.id).not.toBe(STAGE);
  });
});

describe('a picture', () => {
  it('goes as a file, saying what it is for', async () => {
    const kept = { key: 'k', w: 4, h: 3, address: 'a' };
    answers([201, { data: kept }]);
    expect(
      await maker.keepPortalPicture({
        id,
        for: 'stage',
        stageId: STAGE,
        file: PNG,
      })
    ).toEqual({ ok: true, picture: kept });
    expect(sent[0]).toMatchObject({
      method: 'POST',
      path: `/${id}/pictures`,
      query: { for: 'stage', stageId: STAGE },
    });
    const file = (sent[0]?.body as FormData).get('picture') as File;
    expect([file.type, file.size]).toEqual(['image/png', 8]);

    await maker.keepPortalPicture({
      id,
      for: 'cover',
      stageId: undefined,
      file: PNG,
    });
    expect(sent[1]?.query).toEqual({ organizationId: SPACE, for: 'cover' });
  });

  it('that is none, or too large, is refused with words and not sent', async () => {
    answers([201, { data: {} }]);
    for (const file of [
      'data:text/html;base64,aGk=',
      'x',
      `data:image/png;base64,${'A'.repeat(16 * 1024 * 1024)}`,
    ])
      expect(await maker.keepPortalPicture({ id, for: 'cover', file })).toEqual(
        { ok: false, message: expect.stringMatching(/picture/) }
      );
    expect(sent).toEqual([]);
  });

  it('has its two drawings kept, and is told their name', async () => {
    answers([201, { data: { drawn: 'ink1-0f0f0f0f' } }]);
    expect(
      await maker.keepPortalDrawings({
        id,
        key: 'courses/x/cover/1',
        inks: 'ink1',
        paper: PNG,
        dark: PNG,
      })
    ).toEqual({ ok: true, drawn: 'ink1-0f0f0f0f' });
    expect(sent[0]).toMatchObject({
      path: `/${id}/drawings`,
      query: { key: 'courses/x/cover/1', inks: 'ink1' },
    });
    expect([...(sent[0]?.body as FormData).keys()]).toEqual(['paper', 'dark']);
  });
});

it('nothing is asked where the address is no space’s', async () => {
  answers([200, page]);
  host.url = 'http://lvh.me:3000/studio';
  await expect(maker.listPortals(1)).rejects.toMatchObject({ status: 400 });
  expect(sent).toEqual([]);
});
