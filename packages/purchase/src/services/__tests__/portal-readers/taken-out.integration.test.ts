/**
 * A practice taken out of a portal is still theirs who bought the portal
 * before that day, so the checkout sells them nothing they can open. Whoever
 * bought it later is a buyer like any other.
 */
import { entitlements, stagePractices } from '@codex/database/schema';
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import { portalReadersWorld } from '@codex/test-utils/portal-readers-world';
import { and, eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { ownsPiece } from '../../piece-ownership';

const day = (n: number) => new Date(Date.UTC(2026, 0, n, 12));

afterAll(teardownTestDatabase);

it('sells nobody a practice they kept', async () => {
  const db = setupTestDatabase();
  const world = await portalReadersWorld(db, 'taken-out-purchase');
  try {
    // In one portal alone, and taken out of it on the 12th.
    const piece = world.piece('written');
    const owns = (name: 'bought' | 'finished' | 'nobody') =>
      ownsPiece(db, world.person(name), piece);
    await db
      .update(entitlements)
      .set({ grantedAt: day(15) })
      .where(
        and(
          eq(entitlements.userId, world.person('finished')),
          eq(entitlements.courseId, world.portal('live'))
        )
      );
    expect(await owns('bought')).toBe(true);
    expect(await owns('finished')).toBe(true);

    await db
      .update(stagePractices)
      .set({ retiredAt: day(12) })
      .where(eq(stagePractices.contentId, piece));
    expect(await owns('bought')).toBe(true);
    expect(await owns('finished')).toBe(false);
    expect(await owns('nobody')).toBe(false);
  } finally {
    await world.clear();
  }
}, 60_000);
