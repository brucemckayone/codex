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
    const answers = world.written(
      await countDepartureEffects(db, {
        organizationId: world.orgId,
        creatorId: world.person('creator'),
      })
    );
    expect(answers).toEqual(
      answersBefore(new URL('./before.json', import.meta.url), answers)
    );
  } finally {
    await world.clear();
  }
}, 60_000);
