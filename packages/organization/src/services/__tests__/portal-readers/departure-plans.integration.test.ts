/**
 * A creator who leaves: nobody goes on paying by the month for a course of
 * theirs, on sale or not (Codex-xytfk). One taken off sale keeps its monthly
 * payers, on purpose, for as long as its creator is there.
 */
import { content, courseSubscriptions, courses } from '@codex/database/schema';
import {
  meanwhile,
  setupTestDatabase,
  type TestTx,
  teardownTestDatabase,
} from '@codex/test-utils';
import {
  dropPlansOf,
  PORTALS,
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, expect, it } from 'vitest';
import { withdrawCatalogueOnDeparture } from '../../catalogue-departure';
import { countDepartureEffects } from '../../departure-preview';

const db = setupTestDatabase();
const AT = new Date(Date.UTC(2026, 1, 1));
const BEFORE = new Date(Date.UTC(2026, 0, 12, 12));
let world: PortalReadersWorld;

beforeEach(async () => {
  world = await portalReadersWorld(db, 'departure-plans');
}, 60_000);
afterEach(() => world.clear());
afterAll(teardownTestDatabase);

const leave = () =>
  db.transaction((tx) =>
    withdrawCatalogueOnDeparture(tx, {
      organizationId: world.orgId,
      creatorId: world.person('creator'),
      at: AT,
    })
  );
const standing = async () =>
  Object.fromEntries(
    await Promise.all(
      PORTALS.map(async (name) => {
        const [row] = await db
          .select()
          .from(courses)
          .where(eq(courses.id, world.portal(name)));
        return [name, [row?.status, row?.offSaleAt]] as const;
      })
    )
  );

it('ends the monthly plans of a course that is not on sale', async () => {
  const left = await leave();
  expect(await standing()).toEqual({
    live: ['archived', AT],
    second: ['archived', AT],
    empty: ['archived', AT],
    // Not on sale, and paid for: stamped, and otherwise as they were.
    takenDown: ['draft', AT],
    neverOut: ['draft', AT],
    deleted: ['published', AT],
    // Stamped at an earlier departure: that day stays.
    creatorLeft: ['archived', BEFORE],
  });
  expect([...left.endedPlanCourseIds].sort()).toEqual(
    (['takenDown', 'neverOut', 'deleted'] as const).map(world.portal).sort()
  );
  expect(left.courseIds).toHaveLength(3);
});

it('holds what they made in the order in which everybody does', async () => {
  const pieces = await db
    .select({ id: content.id })
    .from(content)
    .where(
      and(
        eq(content.organizationId, world.orgId),
        eq(content.creatorId, world.person('creator')),
        eq(content.status, 'published'),
        isNull(content.deletedAt)
      )
    )
    .orderBy(sql`ctid`);
  // Two that stand the other way round in the table.
  const at = pieces.findIndex(({ id }, i) => id > (pieces[i + 1]?.id ?? id));
  const [high = '', low = ''] = [pieces[at]?.id, pieces[at + 1]?.id];
  expect(low < high && low !== '').toBe(true);
  const hold = (tx: TestTx, id: string) =>
    tx
      .select({ id: content.id })
      .from(content)
      .where(eq(content.id, id))
      .for('no key update');
  const left = await meanwhile(
    db,
    (tx) => hold(tx, low),
    leave,
    (tx) => hold(tx, high)
  );
  expect(left).toMatchObject({
    contentIds: expect.arrayContaining([low, high]),
  });
});

/** Every plan of the draft `neverOut` in one state. */
const plansOfTheDraft = (status: string) =>
  db
    .update(courseSubscriptions)
    .set({ status })
    .where(eq(courseSubscriptions.courseId, world.portal('neverOut')));

it('leaves a draft alone that nobody pays for', async () => {
  await plansOfTheDraft('cancelled');
  const left = await leave();
  expect((await standing()).neverOut).toEqual(['draft', null]);
  expect(left.endedPlanCourseIds).not.toContain(world.portal('neverOut'));
});

// Not stamped, the person could undo the cancel after the creator had gone,
// and nothing would ever end it (`reactivateForUser` asks `off_sale_at`).
it('stamps a draft whose last plan is ending already', async () => {
  await plansOfTheDraft('cancelling');
  await leave();
  expect((await standing()).neverOut).toEqual(['draft', AT]);
});

it('leaves no page of theirs open that was taken off sale', async () => {
  await db
    .update(courses)
    .set({ saleEndedAt: BEFORE })
    .where(
      inArray(courses.id, [world.portal('live'), world.portal('takenDown')])
    );
  // The other of the two has nobody left who pays by the month.
  await dropPlansOf(db, [world.portal('takenDown')]);
  await leave();
  // So its members keep it until their next payment, as with any of theirs.
  expect((await standing()).takenDown).toEqual(['draft', AT]);
  const rows = await db
    .select({ saleEndedAt: courses.saleEndedAt })
    .from(courses)
    .where(eq(courses.organizationId, world.orgId));
  expect(rows.every(({ saleEndedAt }) => saleEndedAt === null)).toBe(true);
});

it('says beforehand how many plans will end, all of them', async () => {
  const preview = await countDepartureEffects(db, {
    organizationId: world.orgId,
    creatorId: world.person('creator'),
  });
  // Two people pay by the month, for each of the seven.
  expect(preview?.courseSubscriptions).toBe(14);
  expect(preview?.coursesOnSale).toBe(3);
});
