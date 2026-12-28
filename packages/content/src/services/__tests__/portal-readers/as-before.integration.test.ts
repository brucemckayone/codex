/**
 * Who would lose a piece, and whether a portal still keeps it out of the
 * library, exactly as before the portal maker. The world, and what the file
 * is, are in `@codex/test-utils/portal-readers-world`.
 */
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  answersBefore,
  askWhich,
  PIECES,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { afterAll, expect, it } from 'vitest';
import type { DatabaseTransaction } from '../../../types';
import { holderCountsOf } from '../../content-buyers';
import { isHeldByPortal } from '../../portal-hold';

afterAll(teardownTestDatabase);

it('counts a piece’s holders and its portals exactly as before', async () => {
  const db = setupTestDatabase();
  const world = await portalReadersWorld(db, 'readers-content');
  try {
    const answers = world.written({
      'people who would lose it': await holderCountsOf(
        db,
        PIECES.map(world.piece)
      ),
      'kept by a portal': await askWhich(PIECES, (name) =>
        db.transaction((tx) =>
          isHeldByPortal(
            tx as unknown as DatabaseTransaction,
            world.piece(name)
          )
        )
      ),
    });
    expect(answers).toEqual(
      answersBefore(new URL('./before.json', import.meta.url), answers)
    );
  } finally {
    await world.clear();
  }
}, 60_000);
