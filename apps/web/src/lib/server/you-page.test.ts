/**
 * The You page's reads (Codex-4mxee.10.5): your place at the org, from the
 * reads that already exist. What you bought counts only here; a read that
 * decides a rung failing fails the place (never a member offered a
 * membership), and the page says so.
 */
import { describe, expect, it, vi } from 'vitest';
import { loadYouPage } from './you-page';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const ORG_ID = '11111111-1111-4111-8111-111111111111';

const row = (id: string, over: Record<string, unknown>) => ({
  id,
  slug: id,
  title: id,
  contentType: 'video',
  thumbnailUrl: null,
  mediaItem: null,
  publishedAt: '2026-12-01T00:00:00.000Z',
  categorySlugs: [],
  organization: { slug: 'org' },
  creator: { id: 'c1', name: 'Ada' },
  ...over,
});

const ROWS = [
  row('free', { isFree: true }),
  row('fol', { isFollowerGated: true }),
  row('buy', { isPurchasable: true, priceCents: 1200 }),
];

function fakeApi() {
  return {
    content: {
      getPublicContent: vi.fn(async (_params: URLSearchParams) => ({
        items: ROWS,
        pagination: { total: ROWS.length },
      })),
    },
    access: {
      listPublishedJourneys: vi.fn(async () => [
        { courseId: 'course-a', priceCents: 4900 },
      ]),
    },
    account: {
      getPurchaseHistory: vi.fn(async () => ({
        items: [{ courseId: 'course-a' }, { contentId: 'elsewhere' }],
      })),
    },
    subscription: {
      getCurrent: vi.fn(async () => ({
        status: 'active',
        tier: {
          id: 't1',
          name: 'Soul Path',
          priceMonthly: 1500,
          priceAnnual: 14400,
        },
      })),
    },
    org: {
      getMyMembership: vi.fn(async () => ({ role: null, status: null })),
      isFollowing: vi.fn(async () => ({ following: true })),
    },
    tiers: {
      list: vi.fn(async () => [{ priceMonthly: 1500, priceAnnual: 14400 }]),
    },
  };
}

const load = (api: ReturnType<typeof fakeApi>) =>
  loadYouPage(api as never, ORG_ID);

describe('loadYouPage', () => {
  it('reads a member’s place: following, what is free, what they own here', async () => {
    const api = fakeApi();
    const { place } = await load(api);
    expect(place).toEqual({
      ok: true,
      value: {
        following: true,
        freeCount: 2,
        // The portal bought here counts; a piece bought at another org does not.
        owned: 1,
        cheapestCents: 1200,
        member: true,
        standing: 'renews',
        endsOn: null,
        team: false,
        fromMonthlyCents: 1500,
      },
    });
    const [params] = api.content.getPublicContent.mock.calls[0] ?? [];
    expect(params?.get('orgId')).toBe(ORG_ID);
    expect(api.access.listPublishedJourneys).toHaveBeenCalledWith(
      ORG_ID,
      expect.anything()
    );
  });

  it('fails the place when the membership is not read, never guessing it', async () => {
    const api = fakeApi();
    api.subscription.getCurrent.mockRejectedValueOnce(new Error('down'));
    expect((await load(api)).place).toEqual({ ok: false });
  });

  it('fails the place when the purchases are not read (an owner must not be asked to buy)', async () => {
    const api = fakeApi();
    api.account.getPurchaseHistory.mockRejectedValueOnce(new Error('down'));
    expect((await load(api)).place).toEqual({ ok: false });
  });

  it('reads following as not following when that read alone fails', async () => {
    const api = fakeApi();
    api.org.isFollowing.mockRejectedValueOnce(new Error('down'));
    const { place } = await load(api);
    expect(place.ok && place.value.following).toBe(false);
  });
});
