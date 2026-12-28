/**
 * Which pieces somebody has already, exactly as before the portal maker: the
 * checkout sells nobody what a portal they bought opens to them. The world,
 * and what the file is, are in `@codex/test-utils/portal-readers-world`.
 */
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  answersBefore,
  askEach,
  askWhich,
  PEOPLE,
  PIECES,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { afterAll, expect, it } from 'vitest';
import { ownsPiece } from '../../piece-ownership';

afterAll(teardownTestDatabase);

it('says a piece is theirs already, exactly as before', async () => {
  const db = setupTestDatabase();
  const world = await portalReadersWorld(db, 'readers-purchase');
  try {
    const answers = world.written(
      await askEach(PEOPLE, (who) =>
        askWhich(PIECES, (name) =>
          ownsPiece(db, world.person(who), world.piece(name))
        )
      )
    );
    expect(answers).toEqual(
      answersBefore(new URL('./before.json', import.meta.url), answers)
    );
  } finally {
    await world.clear();
  }
}, 60_000);
