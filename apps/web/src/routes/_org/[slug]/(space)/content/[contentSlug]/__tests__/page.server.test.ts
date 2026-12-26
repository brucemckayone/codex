/**
 * The org content detail page never ships a locked piece's raw body to the
 * browser (Codex-osuqt review).
 *
 * The row comes from the public list, which used to strip the body only when
 * `isFree` was false. A row flagged free that also carries a gate (the course
 * service writes isFree + courseOnly on purpose) kept its full body. It reached
 * the browser two ways, and both are pinned here:
 *   - the load returned the row as-is, so the text was in the load payload;
 *   - the row was read through the `getPublicContent` REMOTE query, whose SSR
 *     result SvelteKit serialises into the page for hydration, so the body
 *     shipped whatever the load returned (measured live).
 * The rendered `contentBodyHtml` is the only body the page may send.
 *
 * And the other side (Codex-039vo): a gated piece's public row carries no
 * body, so an entitled reader's body comes from the access check. The page
 * used to render the stripped row, so every entitled reader got an empty page.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockServerGetPublicContent = vi.hoisted(() => vi.fn());
// The org's topics, for the meta line's "in Ritual" (Codex-4mxee.9.2).
const mockGetPublicCategories = vi.hoisted(() =>
  vi.fn(() => Promise.resolve([] as unknown[]))
);
// Mocked only so a regression back onto the remote query is caught.
const mockRemoteGetPublicContent = vi.hoisted(() =>
  vi.fn(() => Promise.resolve({ items: [] }))
);
const mockContentCourses = vi.hoisted(() => vi.fn(() => Promise.resolve(null)));
const mockGetStreamingUrl = vi.hoisted(() => vi.fn());
const mockGetWithdrawnContent = vi.hoisted(() => vi.fn());
const mockGetProgress = vi.hoisted(() => vi.fn(() => Promise.resolve(null)));
const mockSetHeaders = vi.hoisted(() => vi.fn());
const mockGetCurrentSubscription = vi.hoisted(() => vi.fn());
const mockListTiers = vi.hoisted(() => vi.fn());
// The org's public info, the request's own read of it (`readPlaceOrg`).
// Unanswered by default: the load then takes the org layout's, as before.
const mockGetPublicInfo = vi.hoisted(() => vi.fn());
const mockLogger = vi.hoisted(() => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock('$lib/observability', () => ({ logger: mockLogger }));

vi.mock('$lib/remote/content.remote', () => ({
  getPublicContent: mockRemoteGetPublicContent,
}));

vi.mock('$lib/server/api', () => ({
  createServerApi: vi.fn(() => ({
    access: {
      contentCourses: mockContentCourses,
      getStreamingUrl: mockGetStreamingUrl,
      getProgress: mockGetProgress,
      getWithdrawnContent: mockGetWithdrawnContent,
    },
    content: {
      getPublicContent: mockServerGetPublicContent,
      getPublicCategories: mockGetPublicCategories,
    },
    subscription: { getCurrent: mockGetCurrentSubscription },
    tiers: { list: mockListTiers },
    org: { getPublicInfo: mockGetPublicInfo },
  })),
}));

const row = (overrides: Record<string, unknown>) => ({
  id: 'c9',
  slug: 'practice',
  title: 'Practice',
  contentType: 'written',
  organizationId: 'o1',
  isFree: true,
  isPurchasable: false,
  priceCents: null,
  isTierGated: false,
  includedInTierIds: [],
  isFollowerGated: false,
  isTeamOnly: false,
  courseOnly: false,
  contentBody: 'the article text',
  contentBodyJson: null,
  ...overrides,
});

const event = (contentSlug = 'practice', user: { id: string } | null = null) =>
  ({
    params: { slug: 'studio-alpha', contentSlug },
    parent: () => Promise.resolve({ org: { id: 'o1', slug: 'studio-alpha' } }),
    locals: { user },
    platform: { env: {} },
    cookies: { get: vi.fn() },
    setHeaders: mockSetHeaders,
    depends: vi.fn(),
  }) as never;

/**
 * A load's data with every streamed promise resolved. JSON.stringify writes a
 * Promise as `{}`, but SvelteKit serialises each resolved value into the page.
 */
const settled = async (data: Record<string, unknown>) =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(data).map(async ([key, value]) => [key, await value])
    )
  );

/** The URLSearchParams the page sent to the server API, as an object. */
const sentParams = () =>
  Object.fromEntries(
    (mockServerGetPublicContent.mock.calls[0]?.[0] as URLSearchParams).entries()
  );

describe('org content detail: the browser never receives a raw body', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reads the piece and its related strip through the server API, never the serialised remote query', async () => {
    mockServerGetPublicContent.mockResolvedValue({
      items: [row({ contentBody: 'a related article body' })],
    });
    const { load } = await import('../+page.server');

    const data = (await load(event())) as {
      relatedContent: Promise<Array<{ contentBody: unknown }>>;
    };

    expect(sentParams()).toEqual({
      orgId: 'o1',
      slug: 'practice',
      limit: '1',
    });
    // Any remote call would put full rows in the page's hydration cache.
    expect(mockRemoteGetPublicContent).not.toHaveBeenCalled();
    const related = await data.relatedContent;
    expect(related.length).toBeGreaterThan(0);
    expect(related.every((item) => item.contentBody === null)).toBe(true);
  });

  it('a free-flagged course-only piece is locked and its body is not sent', async () => {
    mockServerGetPublicContent.mockResolvedValue({
      items: [row({ courseOnly: true, contentBody: 'the paid curriculum' })],
    });
    const { load } = await import('../+page.server');

    const data = (await load(event())) as {
      content: { contentBody: unknown; contentBodyJson: unknown };
      contentBodyHtml: string | null;
    };

    expect(data.contentBodyHtml).toBeNull();
    expect(data.content.contentBody).toBeNull();
    expect(data.content.contentBodyJson).toBeNull();
    const shipped = JSON.stringify(await settled(data));
    // The calibration: the streamed related strip resolved to the piece.
    expect(shipped).toContain('"relatedContent":[{"id":"c9"');
    expect(shipped).not.toContain('the paid curriculum');
  });

  it('a public piece still renders: the body arrives as HTML, not as the raw field', async () => {
    mockServerGetPublicContent.mockResolvedValue({
      items: [row({ contentBody: 'the article text' })],
    });
    const { load } = await import('../+page.server');

    const data = (await load(event())) as {
      content: { contentBody: unknown };
      contentBodyHtml: string | null;
    };

    expect(data.contentBodyHtml).toContain('the article text');
    expect(data.content.contentBody).toBeNull();
  });

  it('a failed journey cross-link read is logged, and the page still renders', async () => {
    mockServerGetPublicContent.mockResolvedValue({ items: [row({})] });
    mockContentCourses.mockRejectedValueOnce(new Error('access-api down'));
    const { load } = await import('../+page.server');

    const data = (await load(event())) as { parentCourses: Promise<unknown> };

    expect(await data.parentCourses).toBeNull();
    expect(mockLogger.warn).toHaveBeenCalledWith(
      'Content course links not loaded',
      expect.objectContaining({ contentId: 'c9', error: 'access-api down' })
    );
  });

  it("names the piece's topic, the first of the org's it carries, as the topic page selects", async () => {
    mockServerGetPublicContent.mockResolvedValue({
      items: [row({ categorySlugs: ['meditation', 'ritual'] })],
    });
    mockGetPublicCategories.mockResolvedValueOnce([
      { id: 't1', name: 'Ritual', slug: 'ritual', contentCount: 3 },
      { id: 't3', name: 'Healing', slug: 'healing', contentCount: 4 },
      { id: 't2', name: 'Meditation', slug: 'meditation', contentCount: 5 },
    ]);
    const { load } = await import('../+page.server');

    const data = (await load(event())) as { topic: unknown; topics: unknown };

    expect(mockGetPublicCategories).toHaveBeenCalledExactlyOnceWith('o1');
    expect(data.topic).toEqual({ name: 'Ritual', slug: 'ritual' });
    // All of them too, from the one read: the look's page names each.
    expect(data.topics).toEqual([
      { name: 'Ritual', slug: 'ritual' },
      { name: 'Meditation', slug: 'meditation' },
    ]);
  });

  it('a failed topics read names no topic, and the page still renders', async () => {
    mockServerGetPublicContent.mockResolvedValue({
      items: [row({ categorySlugs: ['ritual'] })],
    });
    mockGetPublicCategories.mockRejectedValueOnce(
      new Error('content-api down')
    );
    const { load } = await import('../+page.server');

    const data = (await load(event())) as {
      topic: unknown;
      topics: unknown;
      contentBodyHtml: string | null;
    };

    expect(data.topic).toBeNull();
    expect(data.topics).toEqual([]);
    expect(data.contentBodyHtml).toContain('the article text');
  });
});

describe('org content detail: an entitled reader of a gated piece sees its body (Codex-039vo)', () => {
  // As the public list returns a gated row: no body.
  const gated = row({
    isFree: false,
    isFollowerGated: true,
    contentBody: null,
  });
  const reader = { id: 'u1' };
  const granted = (body: Record<string, unknown>) => ({
    streamingUrl: null,
    waveformUrl: null,
    expiresAt: '2026-10-23T22:00:00.000Z',
    contentType: 'written',
    ...body,
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the body the access check returned', async () => {
    mockServerGetPublicContent.mockResolvedValue({ items: [gated] });
    mockGetStreamingUrl.mockResolvedValue(
      granted({
        body: { contentBody: 'the followers-only text', contentBodyJson: null },
      })
    );
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', reader))) as {
      contentBodyHtml: string | null;
      hasAccess: boolean | null;
      accessAndProgress: Promise<Record<string, unknown>>;
    };

    expect(mockGetStreamingUrl).toHaveBeenCalledWith('c9', {
      includeBody: true,
    });
    expect(data.contentBodyHtml).toContain('the followers-only text');
    // Said at once, so its page is never drawn as shut while its scripts come.
    expect(data.hasAccess).toBe(true);
    // The raw body rides nothing the page returns but the rendered HTML.
    const access = await data.accessAndProgress;
    expect(access).not.toHaveProperty('body');
  });

  // The gated path must never render from `content`. Seed the gated row WITH
  // a body (as a stale pre-v3 slot or a strip regression would ship it), so
  // these cases fail if the page falls back to the public row.
  const leaky = row({
    isFree: false,
    isFollowerGated: true,
    contentBody: 'the leaked text',
  });

  it('a reader the access check denies gets no body, even from a leaky row', async () => {
    mockServerGetPublicContent.mockResolvedValue({ items: [leaky] });
    const { ApiError } = await import('$lib/server/errors');
    mockGetStreamingUrl.mockRejectedValue(
      new ApiError(403, 'denied', 'ACCESS_DENIED')
    );
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', reader))) as Record<
      string,
      unknown
    >;

    expect(data.contentBodyHtml).toBeNull();
    // Not said ahead of its reason: `false` alone began the preview by itself.
    expect(data.hasAccess).toBeNull();
    expect(JSON.stringify(await settled(data))).not.toContain(
      'the leaked text'
    );
  });

  it('a grant whose /stream carried no body renders none, never the public row', async () => {
    mockServerGetPublicContent.mockResolvedValue({ items: [leaky] });
    mockGetStreamingUrl.mockResolvedValue(granted({}));
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', reader))) as Record<
      string,
      unknown
    >;

    expect(data.contentBodyHtml).toBeNull();
    expect(JSON.stringify(await settled(data))).not.toContain(
      'the leaked text'
    );
  });

  // A failed render used to leave a granted reader a blank page (Codex-uuz1g).
  it('a granted body that fails to render is flagged, so the page says so', async () => {
    mockServerGetPublicContent.mockResolvedValue({ items: [gated] });
    mockGetStreamingUrl.mockResolvedValue(
      granted({
        body: {
          contentBody: null,
          contentBodyJson: {
            type: 'doc',
            content: [{ type: '__no_such_node__' }],
          },
        },
      })
    );
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', reader))) as Record<
      string,
      unknown
    >;

    expect(data.contentBodyHtml).toBeNull();
    expect(data.contentBodyUnavailable).toBe(true);
  });

  it('a granted piece with no text at all is not flagged', async () => {
    mockServerGetPublicContent.mockResolvedValue({ items: [gated] });
    mockGetStreamingUrl.mockResolvedValue(
      granted({ body: { contentBody: null, contentBodyJson: null } })
    );
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', reader))) as Record<
      string,
      unknown
    >;

    expect(data.contentBodyUnavailable).toBe(false);
  });

  // The same flag on every branch that renders a body: the free path is the
  // busiest, and the withdrawn path renders /stream's body too.
  const unrenderable = {
    contentBody: null,
    contentBodyJson: { type: 'doc', content: [{ type: '__no_such_node__' }] },
  };

  it.each([
    ['a visitor', null],
    ['a signed-in reader', reader],
  ])('a public piece whose text fails to render is flagged, for %s', async (_who, user) => {
    mockServerGetPublicContent.mockResolvedValue({
      items: [row(unrenderable)],
    });
    mockGetStreamingUrl.mockResolvedValue(granted({}));
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', user))) as Record<
      string,
      unknown
    >;

    expect(data.contentBodyHtml).toBeNull();
    expect(data.contentBodyUnavailable).toBe(true);
  });

  it('a withdrawn item whose text fails to render is flagged', async () => {
    mockServerGetPublicContent.mockResolvedValue({ items: [] });
    mockGetWithdrawnContent.mockResolvedValue({
      content: row({ isFree: false, isPurchasable: true, priceCents: 900 }),
      held: { by: 'purchase', until: null },
    });
    mockGetStreamingUrl.mockResolvedValue(granted({ body: unrenderable }));
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', reader))) as Record<
      string,
      unknown
    >;

    expect(data.contentBodyHtml).toBeNull();
    expect(data.contentBodyUnavailable).toBe(true);
  });
});

// The read used to end in `.catch(() => null)`, so every content-api outage
// rendered "Content not found" (a 404 that hides an outage).
describe('org content detail: a 404 means the piece does not exist', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('no result is a 404', async () => {
    mockServerGetPublicContent.mockResolvedValue({ items: [] });
    const { load } = await import('../+page.server');

    await expect(load(event())).rejects.toMatchObject({ status: 404 });
  });

  it('a failed read propagates as an error, not a 404', async () => {
    const outage = new Error('content-api unavailable');
    mockServerGetPublicContent.mockRejectedValue(outage);
    const { load } = await import('../+page.server');

    await expect(load(event())).rejects.toBe(outage);
  });

  it('a slug longer than the query accepts is a 404, never sent', async () => {
    const { load } = await import('../+page.server');

    await expect(load(event('x'.repeat(501)))).rejects.toMatchObject({
      status: 404,
    });
    expect(mockServerGetPublicContent).not.toHaveBeenCalled();
  });

  // Postgres refuses NUL in text: sent on, it was a content-api 500.
  it('a slug with a NUL is a 404, never sent', async () => {
    const { load } = await import('../+page.server');

    await expect(load(event('a\0b'))).rejects.toMatchObject({ status: 404 });
    expect(mockServerGetPublicContent).not.toHaveBeenCalled();
  });
});

// Withdrawn from sale (Codex-ov2ii): the public lookup misses, so a reader who
// still has the item used to get "Content not found".
describe('org content detail: an item withdrawn from sale opens for whoever still has it', () => {
  const reader = { id: 'u1' };
  const held = { by: 'purchase', until: null };
  // As the withdrawn read returns it: no body. A LEAKY one is used below, as
  // a regression back to the row's own body would ship it.
  const leaky = row({
    isFree: false,
    isPurchasable: true,
    priceCents: 900,
    contentBody: 'the leaked text',
  });
  const granted = {
    streamingUrl: null,
    waveformUrl: null,
    expiresAt: '2026-10-23T22:00:00.000Z',
    contentType: 'written',
    body: { contentBody: 'the paid text', contentBodyJson: null },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockServerGetPublicContent.mockResolvedValue({ items: [] });
  });

  it('a reader who still has it gets the note, and the body from the access check', async () => {
    mockGetWithdrawnContent.mockResolvedValue({ content: leaky, held });
    mockGetStreamingUrl.mockResolvedValue(granted);
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', reader))) as Record<
      string,
      unknown
    >;

    expect(mockGetWithdrawnContent).toHaveBeenCalledWith({
      orgId: 'o1',
      slug: 'practice',
    });
    expect(mockGetStreamingUrl).toHaveBeenCalledWith('c9', {
      includeBody: true,
    });
    expect(data.withdrawnHeld).toEqual(held);
    expect(data.hasAccess).toBe(true);
    expect(data.contentBodyHtml).toContain('the paid text');
    expect(JSON.stringify(await settled(data))).not.toContain(
      'the leaked text'
    );
  });

  it('a reader without it gets the same 404', async () => {
    const { ApiError } = await import('$lib/server/errors');
    mockGetWithdrawnContent.mockRejectedValue(
      new ApiError(404, 'Content not found', 'NOT_FOUND')
    );
    const { load } = await import('../+page.server');

    await expect(load(event('practice', reader))).rejects.toMatchObject({
      status: 404,
    });
    expect(mockGetStreamingUrl).not.toHaveBeenCalled();
  });

  it('a visitor gets the 404 with no withdrawn read', async () => {
    const { load } = await import('../+page.server');

    await expect(load(event('practice', null))).rejects.toMatchObject({
      status: 404,
    });
    expect(mockGetWithdrawnContent).not.toHaveBeenCalled();
  });

  it('a piece on the storefront never asks the withdrawn read', async () => {
    mockServerGetPublicContent.mockResolvedValue({ items: [row({})] });
    mockGetStreamingUrl.mockResolvedValue(granted);
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', reader))) as Record<
      string,
      unknown
    >;
    await settled(data);

    expect(mockGetWithdrawnContent).not.toHaveBeenCalled();
    expect(data).not.toHaveProperty('withdrawnHeld');
  });
});

// Owner decision, 2026-10-25: "Yes, don't store paid pages" (Codex-hyz1c). A
// reader who later loses access must keep no copy on their own device.
describe('org content detail: a page carrying a gated body is stored nowhere', () => {
  const reader = { id: 'u1' };
  const gated = row({
    isFree: false,
    isFollowerGated: true,
    contentBody: null,
  });
  const grantedWithBody = {
    streamingUrl: null,
    waveformUrl: null,
    expiresAt: '2026-10-23T22:00:00.000Z',
    contentType: 'written',
    body: { contentBody: 'the paid text', contentBodyJson: null },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const sentHeaders = () =>
    mockSetHeaders.mock.calls.map(([headers]) => headers);

  it('a granted gated body: private, no-store', async () => {
    const { CACHE_HEADERS } = await import('$lib/server/cache');
    mockServerGetPublicContent.mockResolvedValue({ items: [gated] });
    mockGetStreamingUrl.mockResolvedValue(grantedWithBody);
    const { load } = await import('../+page.server');

    await load(event('practice', reader));

    expect(sentHeaders()).toEqual([CACHE_HEADERS.FRESH]);
  });

  // Keyed on the grant, not the text: a paid video has no body, but its
  // signed stream URL's token outlives a refund.
  it('a granted paid video (no body, a signed stream): private, no-store', async () => {
    const { CACHE_HEADERS } = await import('$lib/server/cache');
    mockServerGetPublicContent.mockResolvedValue({
      items: [
        row({
          isFree: false,
          isPurchasable: true,
          priceCents: 900,
          contentType: 'video',
          contentBody: null,
        }),
      ],
    });
    mockGetStreamingUrl.mockResolvedValue({
      ...grantedWithBody,
      contentType: 'video',
      streamingUrl: 'https://content-api.test/hls/master.m3u8?token=t',
      body: { contentBody: null, contentBodyJson: null },
    });
    const { load } = await import('../+page.server');

    await load(event('practice', reader));

    expect(sentHeaders()).toEqual([CACHE_HEADERS.FRESH]);
  });

  it('a denied gated piece (no body sent): private, no-cache', async () => {
    const { CACHE_HEADERS } = await import('$lib/server/cache');
    const { ApiError } = await import('$lib/server/errors');
    mockServerGetPublicContent.mockResolvedValue({ items: [gated] });
    mockGetStreamingUrl.mockRejectedValue(
      new ApiError(403, 'denied', 'ACCESS_DENIED')
    );
    const { load } = await import('../+page.server');

    await load(event('practice', reader));

    expect(sentHeaders()).toEqual([CACHE_HEADERS.PRIVATE]);
  });

  it('a public piece, signed in: private, no-cache, so Back restores it', async () => {
    const { CACHE_HEADERS } = await import('$lib/server/cache');
    mockServerGetPublicContent.mockResolvedValue({ items: [row({})] });
    mockGetStreamingUrl.mockResolvedValue(grantedWithBody);
    const { load } = await import('../+page.server');

    await load(event('practice', reader));

    expect(sentHeaders()).toEqual([CACHE_HEADERS.PRIVATE]);
  });

  it('a withdrawn item with its body: private, no-store', async () => {
    const { CACHE_HEADERS } = await import('$lib/server/cache');
    mockServerGetPublicContent.mockResolvedValue({ items: [] });
    mockGetWithdrawnContent.mockResolvedValue({
      content: row({ isFree: false, isPurchasable: true, priceCents: 900 }),
      held: { by: 'purchase', until: null },
    });
    mockGetStreamingUrl.mockResolvedValue(grantedWithBody);
    const { load } = await import('../+page.server');

    await load(event('practice', reader));

    expect(sentHeaders()).toEqual([CACHE_HEADERS.FRESH]);
  });
});

// The outer `.catch` sees only a fault in our own code (fetchAccess catches a
// failed request itself). It failed closed silently, so a code bug looked like
// an outage (Codex-uuz1g). A /stream that returns no promise is such a fault.
describe('org content detail: a thrown access check fails closed and is logged', () => {
  const reader = { id: 'u1' };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetStreamingUrl.mockImplementation(() => undefined);
  });

  it('on a gated piece', async () => {
    mockServerGetPublicContent.mockResolvedValue({
      items: [row({ isFree: false, isFollowerGated: true, contentBody: null })],
    });
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', reader))) as {
      contentBodyHtml: string | null;
      hasAccess: boolean | null;
      accessAndProgress: Promise<{ hasAccess: boolean }>;
    };

    expect(data.contentBodyHtml).toBeNull();
    expect(data.hasAccess).toBeNull();
    expect((await data.accessAndProgress).hasAccess).toBe(false);
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Content access check threw',
      expect.objectContaining({ contentId: 'c9', stack: expect.any(String) })
    );
  });

  it('on a public piece, signed in', async () => {
    mockServerGetPublicContent.mockResolvedValue({ items: [row({})] });
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', reader))) as {
      accessAndProgress: Promise<{ accessCheckFailed?: boolean }>;
    };

    expect((await data.accessAndProgress).accessCheckFailed).toBe(true);
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Content access check threw',
      expect.objectContaining({ contentId: 'c9', stack: expect.any(String) })
    );
  });
});

describe("org content detail: a tier-gated piece's subscription context (Codex-7ms7h)", () => {
  const reader = { id: 'u1' };
  const tier = { id: 'tier-2', sortOrder: 2 };
  const tierGated = row({
    isFree: false,
    isTierGated: true,
    includedInTierIds: ['tier-2'],
    contentBody: null,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockServerGetPublicContent.mockResolvedValue({ items: [tierGated] });
    mockGetCurrentSubscription.mockResolvedValue(null);
    mockListTiers.mockResolvedValue([tier]);
  });

  it('a visitor who is not signed in is never asked for a subscription', async () => {
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', null))) as {
      subscriptionContext: Promise<unknown>;
    };

    expect(await data.subscriptionContext).toMatchObject({
      requiresSubscription: true,
      hasSubscription: false,
      tiers: [tier],
    });
    expect(mockGetCurrentSubscription).not.toHaveBeenCalled();
  });

  it('covers a reader whose plan is in the set, and not one whose plan is not', async () => {
    // Set membership (Codex-2hxff.91): the piece is in Basic and Premium, so
    // a Pro member, though Pro ranks above Basic, is not covered.
    mockServerGetPublicContent.mockResolvedValue({
      items: [
        row({
          isFree: false,
          isTierGated: true,
          includedInTierIds: ['tier-basic', 'tier-premium'],
          contentBody: null,
        }),
      ],
    });
    const { load } = await import('../+page.server');
    const coveredFor = async (tier: { id: string; sortOrder: number }) => {
      mockGetCurrentSubscription.mockResolvedValue({ status: 'active', tier });
      const data = (await load(event('practice', reader))) as {
        subscriptionContext: Promise<{ subscriptionCoversContent: boolean }>;
      };
      return (await data.subscriptionContext).subscriptionCoversContent;
    };

    expect(await coveredFor({ id: 'tier-pro', sortOrder: 2 })).toBe(false);
    expect(await coveredFor({ id: 'tier-premium', sortOrder: 3 })).toBe(true);
  });

  it('a CLOSED piece (gated, no plan ticked) makes neither read', async () => {
    // Owner decision U11: the page says it is not available, so it needs no
    // plan list and no subscription.
    mockServerGetPublicContent.mockResolvedValue({
      items: [
        row({
          isFree: false,
          isTierGated: true,
          includedInTierIds: [],
          contentBody: null,
        }),
      ],
    });
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', reader))) as {
      subscriptionContext: Promise<unknown>;
      cardAccess: Promise<unknown>;
    };

    expect(await data.subscriptionContext).toMatchObject({
      requiresSubscription: true,
      subscriptionCoversContent: false,
      tiers: [],
    });
    expect(mockListTiers).not.toHaveBeenCalled();
    // The paywall reads no subscription; the cards beside the piece read the
    // reader's own standing once (Codex-4mxee.9.2), as Watch does.
    await data.cardAccess;
    expect(mockGetCurrentSubscription).toHaveBeenCalledTimes(1);
  });

  it("a signed-in reader's subscription is read", async () => {
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', reader))) as {
      subscriptionContext: Promise<unknown>;
    };
    await data.subscriptionContext;

    expect(mockGetCurrentSubscription).toHaveBeenCalledWith('o1');
  });

  it.each([
    ['signed in', reader],
    ['not signed in', null],
  ])('%s: a fault is logged at error with its stack, and the tier still offered', async (_label, user) => {
    // A tiers read that returns no promise: a fault in our own code, which
    // the read's own catch never sees.
    mockListTiers.mockImplementation(() => undefined);
    const { load } = await import('../+page.server');

    const data = (await load(event('practice', user))) as {
      subscriptionContext: Promise<unknown>;
    };

    expect(await data.subscriptionContext).toEqual({
      requiresSubscription: true,
      hasSubscription: false,
      subscriptionCoversContent: false,
      currentSubscription: null,
      tiers: [],
      tiersFailed: true,
    });
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Subscription context threw',
      expect.objectContaining({ contentId: 'c9', stack: expect.any(String) })
    );
  });
});

// The player's first state is `data.hasAccess`, read before the streamed check
// lands. It was null, read as false, so a free video with a preview clip
// autoplayed the locked preview until the stream URL arrived (Codex-i8x6z).
describe('org content detail: a signed-in reader of a public piece starts unlocked (Codex-i8x6z)', () => {
  const STREAM = 'https://content-api.test/hls/master.m3u8?token=t';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hasAccess is true while the streamed access check is still in flight', async () => {
    mockServerGetPublicContent.mockResolvedValue({
      items: [row({ contentType: 'video', contentBody: null })],
    });
    let answer: (value: unknown) => void = () => {};
    mockGetStreamingUrl.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    const { load } = await import('../+page.server');

    // Returns with /stream unanswered: the check is streamed, not awaited.
    const data = (await load(event('practice', { id: 'u1' }))) as {
      hasAccess: boolean | null;
      accessAndProgress: Promise<{
        hasAccess: boolean;
        streamingUrl: string | null;
      }>;
    };

    expect(data.hasAccess).toBe(true);
    answer({
      streamingUrl: STREAM,
      waveformUrl: null,
      expiresAt: '2026-11-04T22:00:00.000Z',
      contentType: 'video',
    });
    const access = await data.accessAndProgress;
    expect(access.hasAccess).toBe(true);
    expect(access.streamingUrl).toBe(STREAM);
  });
});

// Part 10.11 (the lead's call, 2026-12-18). On a move (a data request) the org
// is read from the request, never `parent()`, which re-ran the whole org
// layout there. On a first page `parent()` stays: the layout runs beside the
// load anyway, and the page's reads wait for its inside check as before
// (started beside it, they cost a signed-in first answer 59%). Either way,
// what `parent()` re-ran this load for it depends on directly: a sign-in or
// a sign-out (`app:auth`, the root layout's), and the org's version
// (`cache:org-versions`, the org layout's: the org's plans, which gate and
// word a members' piece, its info and its portals).
describe('org content detail: the org, read without parent() on a move', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const run = async (isDataRequest: boolean) => {
    mockServerGetPublicContent.mockResolvedValue({ items: [row({})] });
    mockGetPublicInfo.mockResolvedValueOnce({ id: 'o1', slug: 'studio-alpha' });
    const parent = vi.fn(() =>
      Promise.resolve({ org: { id: 'o1', slug: 'studio-alpha' } })
    );
    const depends = vi.fn();
    const { load } = await import('../+page.server');
    await load({
      ...(event() as object),
      parent,
      depends,
      isDataRequest,
    } as never);
    return { parent, depends };
  };

  it('a move reads its org from the request, and still re-runs on a sign-in or out and on the org’s version', async () => {
    const { parent, depends } = await run(true);
    expect(parent).not.toHaveBeenCalled();
    expect(mockGetPublicInfo).toHaveBeenCalledWith('studio-alpha');
    expect(sentParams()).toMatchObject({ orgId: 'o1', slug: 'practice' });
    expect(depends).toHaveBeenCalledWith('app:auth');
    expect(depends).toHaveBeenCalledWith('cache:org-versions');
  });

  it('a first page takes the org layout’s, which runs beside it anyway, with the same dependencies', async () => {
    const { parent, depends } = await run(false);
    expect(parent).toHaveBeenCalledTimes(1);
    expect(mockGetPublicInfo).not.toHaveBeenCalled();
    expect(sentParams()).toMatchObject({ orgId: 'o1', slug: 'practice' });
    expect(depends).toHaveBeenCalledWith('app:auth');
    expect(depends).toHaveBeenCalledWith('cache:org-versions');
  });
});
