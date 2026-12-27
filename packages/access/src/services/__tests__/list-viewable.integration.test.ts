/**
 * A page of cards asks which of its pieces are open to somebody, and is told
 * what each one alone would say (`canView`): nothing more, and never why.
 *
 * Real DB. Every row hangs off this file's own organisation and people.
 */
import { content, entitlements, subscriptions } from '@codex/database/schema';
import { gateContentToTiers } from '@codex/test-utils';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { ContentAccessService } from '../ContentAccessService';
import { portalWorld } from './helpers/portal-world';

const world = await portalWorld();
const { db, access, orgId, tierId, person, portal, practice } = world;
afterAll(() => world.clear());

const FOR_SALE = { isFree: false, isPurchasable: true, priceCents: 900 };
const NOWHERE = '00000000-0000-4000-8000-00000000dead';

/** Bought by itself: the one thing this world answers by a stand-in. */
const bought = new Map<string, string>();
vi.spyOn(
  (access as unknown as { purchaseService: { verifyPurchase: () => unknown } })
    .purchaseService,
  'verifyPurchase'
).mockImplementation(
  (async (contentId: string, userId: string) =>
    bought.get(contentId) === userId) as never
);

const theirs = await portal();
const others = await portal();
const pieces = {
  inTheirPortal: await practice(theirs.stageId, FOR_SALE),
  inAnother: await practice(others.stageId, FOR_SALE),
  forMembers: await practice(others.stageId, { isFree: false }),
  bought: await practice(others.stageId, FOR_SALE),
  free: await practice(others.stageId, { isFree: true }),
  draft: await practice(others.stageId, { ...FOR_SALE, status: 'draft' }),
  deleted: await practice(others.stageId, FOR_SALE),
  nowhere: NOWHERE,
};
await gateContentToTiers(db, {
  contentId: pieces.forMembers,
  organizationId: orgId,
  tierIds: [tierId],
});
await db
  .update(content)
  .set({ deletedAt: new Date() })
  .where(eq(content.id, pieces.deleted));
const ALL = Object.values(pieces);
const named = (ids: string[]) =>
  Object.entries(pieces)
    .filter(([, id]) => ids.includes(id))
    .map(([name]) => name);

async function each(userId: string): Promise<string[]> {
  const open: string[] = [];
  for (const id of ALL) if (await access.canView(userId, id)) open.push(id);
  return open;
}

const buyer = await person('none');
await db.insert(entitlements).values({
  userId: buyer,
  courseId: theirs.id,
  organizationId: orgId,
  source: 'course_purchase',
});
bought.set(pieces.bought, buyer);
const member = await person();
const held = await person();
await db
  .update(subscriptions)
  .set({ disputedAt: new Date() })
  .where(eq(subscriptions.userId, held));
const PEOPLE: [string, string, string[]][] = [
  [
    'who bought a portal and a piece',
    buyer,
    ['inTheirPortal', 'bought', 'free'],
  ],
  [
    'on a plan',
    member,
    // Not out, and still open to whoever is in a portal that holds it.
    ['inTheirPortal', 'inAnother', 'forMembers', 'bought', 'free', 'draft'],
  ],
  ['on a plan that a dispute holds', held, ['free']],
  ['whose plan has ended', await person('ended'), ['free']],
  ['with nothing', await person('none'), ['free']],
];

describe('listViewable', () => {
  it.each(
    PEOPLE
  )('somebody %s: as each piece alone says', async (_, who, open) => {
    const told = await access.listViewable(who, ALL);
    expect(told).toEqual(await each(who));
    expect(named(told)).toEqual(open);
  });

  it('decides each piece once, by canView and nothing else, a few at a time', async () => {
    let now = 0;
    let most = 0;
    const canView = vi
      .spyOn(access as ContentAccessService, 'canView')
      .mockImplementation(async (_, id) => {
        most = Math.max(most, ++now);
        await new Promise((done) => setTimeout(done, 2));
        now -= 1;
        return Number(id) % 2 === 0;
      });
    const ids = Array.from({ length: 10 }, (_, n) => String(n));
    expect(await access.listViewable(buyer, [...ids, '3', '4'])).toEqual([
      '0',
      '2',
      '4',
      '6',
      '8',
    ]);
    expect(canView.mock.calls.map(([, id]) => id)).toEqual(ids);
    expect(most).toBe(4);
    canView.mockRestore();
  });
});
