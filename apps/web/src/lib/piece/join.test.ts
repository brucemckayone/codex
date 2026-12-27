/** Joining a space from a page of it: said at once, true, and taken back when it was not. */
import { beforeEach, expect, it, vi } from 'vitest';

const order = vi.hoisted(() => [] as string[]);
const follow = vi.hoisted(() => vi.fn<(orgId: string) => Promise<void>>());
vi.mock('$app/navigation', () => ({
  invalidate: async (what: string) => void order.push(`read ${what}`),
}));
vi.mock('$lib/client/following.svelte', () => ({
  followingStore: {
    set: (orgId: string, on: boolean) => void order.push(`${orgId} ${on}`),
  },
}));
vi.mock('$lib/observability', () => ({ logger: { warn: vi.fn() } }));
vi.mock('$lib/remote/org.remote', () => ({ followOrganization: follow }));

const { joinSpace } = await import('./join');

beforeEach(() => {
  order.length = 0;
  follow.mockReset().mockImplementation(async () => void order.push('asked'));
});

it('is said at once, asked, and then what is theirs is read again', async () => {
  expect(await joinSpace('org')).toBe(true);
  expect(order).toEqual(['org true', 'asked', 'read app:auth']);
});

it('is taken back when it did not get through, and nothing is read again', async () => {
  follow.mockRejectedValue(new Error('offline'));
  expect(await joinSpace('org')).toBe(false);
  expect(order).toEqual(['org true', 'org false']);
});
