/**
 * What somebody's portals open to them, as the cards are told it. The list and
 * the access decision must never part: a card that asks for money, a
 * membership or a follow leads to a checkout that would take it.
 *
 * Real DB. Every row hangs off this file's own organisation and people.
 */
import { courseStages, courses, entitlements } from '@codex/database/schema';
import { gateContentToTiers } from '@codex/test-utils';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { portalWorld } from './helpers/portal-world';

const world = await portalWorld();
const { db, access, orgId, tierId, person, portal, practice } = world;

afterAll(() => world.clear());

type Values = Parameters<typeof practice>[1];
type State = 'out' | 'taken down' | 'deleted';

/** Each kind of piece, and the portals that open it to the people in them. */
const KINDS: [string, Values, Record<State, boolean>][] = [
  [
    'for followers',
    { isFree: false, isFollowerGated: true },
    { out: true, 'taken down': true, deleted: false },
  ],
  [
    'for members',
    { isFree: false },
    { out: true, 'taken down': true, deleted: true },
  ],
  [
    'sold by itself',
    { isFree: false, isPurchasable: true, priceCents: 900 },
    { out: true, 'taken down': true, deleted: true },
  ],
  [
    'for the team',
    { isFree: false, isTeamOnly: true },
    { out: false, 'taken down': false, deleted: false },
  ],
];
const STATES: Record<State, Partial<typeof courses.$inferInsert>> = {
  out: {},
  'taken down': { status: 'draft' },
  deleted: { deletedAt: new Date() },
};

async function pieceIn(kind: string, values: Values) {
  const { id: courseId, stageId } = await portal();
  const contentId = await practice(stageId, values);
  if (kind === 'for members') {
    await gateContentToTiers(db, {
      contentId,
      organizationId: orgId,
      tierIds: [tierId],
    });
  }
  return { courseId, stageId, contentId };
}

/** Somebody who bought this portal, and has no membership and follows nobody. */
async function buyerOf(courseId: string) {
  const userId = await person('none');
  await db.insert(entitlements).values({
    userId,
    courseId,
    organizationId: orgId,
    source: 'course_purchase',
  });
  return userId;
}

const told = async (userId: string, contentId: string) =>
  (await access.listPiecesOpenedByPortals(userId, orgId)).includes(contentId);

describe.each(
  KINDS
)('a piece %s, in a portal somebody bought', (kind, values, opens) => {
  it.each(
    Object.keys(STATES) as State[]
  )('%s: the list says what the decision does', async (state) => {
    const { courseId, contentId } = await pieceIn(kind, values);
    const buyer = await buyerOf(courseId);
    await db
      .update(courses)
      .set({ title: 'A portal', ...STATES[state] })
      .where(eq(courses.id, courseId));

    expect(await access.canView(buyer, contentId)).toBe(opens[state]);
    expect(await told(buyer, contentId)).toBe(opens[state]);
  });

  it('is in nobody else’s list, nor in theirs once the grant is revoked', async () => {
    const { courseId, contentId } = await pieceIn(kind, values);
    expect(await told(await person('none'), contentId)).toBe(false);
    expect(await told(await person('ended'), contentId)).toBe(false);
    // In a portal, and not in this one.
    const elsewhere = await buyerOf((await portal()).id);
    expect(await told(elsewhere, contentId)).toBe(false);

    const refunded = await buyerOf(courseId);
    await db
      .update(entitlements)
      .set({ revokedAt: new Date() })
      .where(eq(entitlements.userId, refunded));
    expect(await told(refunded, contentId)).toBe(false);
  });
});

const FOR_SALE: Values = {
  isFree: false,
  isPurchasable: true,
  priceCents: 900,
};

it('a membership that a portal is in opens its pieces too', async () => {
  const { contentId } = await pieceIn('sold by itself', FOR_SALE);
  const member = await person();
  expect(await access.canView(member, contentId)).toBe(true);
  expect(await told(member, contentId)).toBe(true);
});

it('a practice added to a portal they are in is in the list at once, and out again with its stage', async () => {
  const { courseId, stageId } = await pieceIn('sold by itself', FOR_SALE);
  const buyer = await buyerOf(courseId);
  const added = await practice(stageId, FOR_SALE);
  expect(await told(buyer, added)).toBe(true);

  await db
    .update(courseStages)
    .set({ deletedAt: new Date() })
    .where(eq(courseStages.id, stageId));
  expect(await told(buyer, added)).toBe(false);
  expect(await access.canView(buyer, added)).toBe(false);
});

it('says nothing of a free piece, of one only in its portal, or of one taken down: no card asks anything for them', async () => {
  const { id: courseId, stageId } = await portal();
  const buyer = await buyerOf(courseId);
  for (const values of [
    { isFree: true },
    { isFree: false, courseOnly: true },
    { ...FOR_SALE, status: 'draft' as const },
  ]) {
    expect(await told(buyer, await practice(stageId, values))).toBe(false);
  }
});

it('answers for one space only', async () => {
  const { courseId } = await pieceIn('sold by itself', FOR_SALE);
  const buyer = await buyerOf(courseId);
  expect(
    await access.listPiecesOpenedByPortals(buyer, crypto.randomUUID())
  ).toEqual([]);
});
