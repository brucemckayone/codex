/**
 * A practice taken out of a portal: those who had the portal before that day
 * would still lose it if the piece were deleted, and are counted. The portal
 * itself holds it no more, so it is free to stand in the library again.
 */
import {
  courseStages,
  entitlements,
  purchases,
  stagePractices,
} from '@codex/database/schema';
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import { portalReadersWorld } from '@codex/test-utils/portal-readers-world';
import { and, eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import type { DatabaseTransaction } from '../../../types';
import { countHolders } from '../../content-buyers';
import { isHeldByPortal } from '../../portal-hold';

const day = (n: number) => new Date(Date.UTC(2026, 0, n, 12));

afterAll(teardownTestDatabase);

it.each([
  'practice',
  'stage',
])('counts those who keep it, when a %s was taken out', async (what) => {
  const db = setupTestDatabase();
  const world = await portalReadersWorld(db, `taken-out-content-${what}`);
  try {
    const piece = world.piece('written');
    const held = () =>
      db.transaction((tx) =>
        isHeldByPortal(tx as unknown as DatabaseTransaction, piece)
      );
    // Bought: three, one of them refunded since is a fourth; given: one.
    expect(await countHolders(db, piece)).toBe(4);
    expect(await held()).toBe(true);

    // One bought it, and one was given it, after the 12th.
    for (const name of ['finished', 'given'] as const) {
      await db
        .update(entitlements)
        .set({ grantedAt: day(15) })
        .where(
          and(
            eq(entitlements.userId, world.person(name)),
            eq(entitlements.courseId, world.portal('live'))
          )
        );
    }
    await db
      .update(purchases)
      .set({ purchasedAt: day(15) })
      .where(eq(purchases.customerId, world.person('finished')));
    if (what === 'practice') {
      await db
        .update(stagePractices)
        .set({ retiredAt: day(12) })
        .where(eq(stagePractices.contentId, piece));
    } else {
      await db
        .update(courseStages)
        .set({ retiredAt: day(12) })
        .where(eq(courseStages.id, world.stage('live', 'one')));
    }
    expect(await countHolders(db, piece)).toBe(2);
    expect(await held()).toBe(false);

    // A disputed purchase has lost its grant, and still counts by itself.
    await db
      .update(entitlements)
      .set({ revokedAt: day(20) })
      .where(eq(entitlements.userId, world.person('bought')));
    expect(await countHolders(db, piece)).toBe(2);
  } finally {
    await world.clear();
  }
}, 60_000);
