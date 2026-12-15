/**
 * New since's own page (Codex-4mxee.10.5): it counts from the same visit as
 * For you's row, reads everything that came in (not the row's twelve), and a
 * failed read is never an empty one.
 */
import { describe, expect, it, vi } from 'vitest';
import { loadNewSincePage, NEW_SINCE_PAGE_CAP } from './new-since-page';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const NOW = new Date('2026-12-15T12:00:00.000Z');
const SINCE = '2026-12-08T09:00:00.000Z';

const row = (i: number) => ({
  id: `p${i}`,
  slug: `p${i}`,
  title: `Piece ${i}`,
  contentType: i % 2 ? 'audio' : 'video',
  thumbnailUrl: null,
  mediaItem: { durationSeconds: 600, thumbnailUrl: null },
  publishedAt: '2026-12-14T00:00:00.000Z',
  categorySlugs: [],
  organization: { slug: 'org' },
  creator: { id: 'c1', name: 'Ada' },
  isFree: true,
});

function fakeApi(total: number, sinceAt: string | null = SINCE) {
  return {
    content: {
      getPublicContent: vi.fn(async (params: URLSearchParams) => {
        const page = Number(params.get('page'));
        const limit = Number(params.get('limit'));
        const from = (page - 1) * limit;
        const count = Math.max(0, Math.min(limit, total - from));
        return {
          items: Array.from({ length: count }, (_, i) => row(from + i)),
          pagination: { total },
        };
      }),
    },
    account: {
      recordOrgVisit: vi.fn(async () => ({
        sinceAt,
        lastSeenAt: NOW.toISOString(),
      })),
      getPurchaseHistory: vi.fn(async () => ({ items: [] })),
    },
    subscription: { getCurrent: vi.fn(async () => null) },
    org: {
      getMyMembership: vi.fn(async () => ({ role: null, status: null })),
      isFollowing: vi.fn(async () => ({ following: true })),
    },
    tiers: { list: vi.fn(async () => []) },
  };
}

const load = (api: ReturnType<typeof fakeApi>) =>
  loadNewSincePage(api as never, ORG_ID, NOW);

describe('loadNewSincePage', () => {
  it('counts from the visit row’s since, strictly after it, and reads every page', async () => {
    const api = fakeApi(120);
    const data = await load(api);

    expect(api.account.recordOrgVisit).toHaveBeenCalledWith(ORG_ID);
    const asked = api.content.getPublicContent.mock.calls.map(
      ([params]) => params
    );
    expect(asked.map((p) => p.get('publishedAfter'))).toEqual([
      SINCE,
      SINCE,
      SINCE,
    ]);
    expect(asked.map((p) => p.get('orgId'))).toEqual([ORG_ID, ORG_ID, ORG_ID]);
    expect(asked.map((p) => p.get('sort'))).toEqual([
      'newest',
      'newest',
      'newest',
    ]);

    expect(data.newSince.ok).toBe(true);
    if (!data.newSince.ok) return;
    expect(data.newSince.value.from).toBe(SINCE);
    expect(data.newSince.value.first).toBe(false);
    // The row reads twelve; the page reads them all, so its count is the bar's.
    expect(data.newSince.value.pieces).toHaveLength(120);
    expect(data.newSince.value.total).toBe(120);
    expect(data.newSince.value.capped).toBe(false);
    expect(data.now).toBe(NOW.toISOString());
  });

  it('reads this week when there is no earlier visit', async () => {
    const data = await load(fakeApi(2, null));
    expect(data.newSince.ok && data.newSince.value.first).toBe(true);
    expect(data.newSince.ok && data.newSince.value.from).toBe(
      '2026-12-08T12:00:00.000Z'
    );
  });

  it('shows the newest when more came in than it reads', async () => {
    const data = await load(fakeApi(NEW_SINCE_PAGE_CAP + 30));
    expect(data.newSince.ok && data.newSince.value.pieces.length).toBe(
      NEW_SINCE_PAGE_CAP
    );
    expect(data.newSince.ok && data.newSince.value.capped).toBe(true);
  });

  it('says it did not load, never "nothing new", when the list fails', async () => {
    const api = fakeApi(3);
    api.content.getPublicContent.mockRejectedValueOnce(new Error('down'));
    const data = await load(api);
    expect(data.newSince).toEqual({ ok: false });
    // What opens the cards is read on its own.
    expect(data.access).toMatchObject({ ok: true });
  });

  it('says it did not load when the visit is not recorded', async () => {
    const api = fakeApi(3);
    api.account.recordOrgVisit.mockRejectedValueOnce(new Error('down'));
    const data = await load(api);
    expect(data.newSince).toEqual({ ok: false });
    expect(api.content.getPublicContent).not.toHaveBeenCalled();
  });
});
