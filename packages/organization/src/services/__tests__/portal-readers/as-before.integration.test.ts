/**
 * What a creator's leaving would take from others, exactly as before the
 * portal maker. The world, and what the file is, are in
 * `@codex/test-utils/portal-readers-world`.
 */
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  answersBefore,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { afterAll, expect, it } from 'vitest';
import { countDepartureEffects } from '../../departure-preview';

afterAll(teardownTestDatabase);

it('counts what goes with a creator exactly as before', async () => {
  const db = setupTestDatabase();
  const world = await portalReadersWorld(db, 'readers-organization');
  try {
    const counted = world.written(
      await countDepartureEffects(db, {
        organizationId: world.orgId,
        creatorId: world.person('creator'),
      })
    );
    // The one number meant to differ (Codex-xytfk): the monthly plans of their
    // courses that aren't on sale end with them too, and are told of. The two
    // who pay by the month do so for all seven here, three of them on sale.
    expect(counted).toMatchObject({ courseSubscriptions: 14 });
    const answers = { ...(counted as object), courseSubscriptions: 6 };
    expect(answers).toEqual(
      answersBefore(new URL('./before.json', import.meta.url), answers)
    );
  } finally {
    await world.clear();
  }
}, 60_000);
