import { and, type Database, eq, gt, schema } from '@codex/database';
import type { SecondaryStorage } from '@codex/security';

/**
 * Delete the copy in KV of every session a person holds, going by the rows.
 *
 * A worker that finds a session's copy asks nothing else, so a copy left
 * behind keeps its device signed in until the session would have ended.
 * BetterAuth deletes the copies on its own list of a person's sessions
 * (`active-sessions-<userId>`), and that list can be short of one: it is read,
 * added to and written back with no lock, over reads that may be a minute old,
 * so two devices signing in at once in two places can leave only one on it.
 * The rows have every session.
 *
 * Call it BEFORE the rows are deleted. `copies` is the storage BetterAuth was
 * given, the one owner of these keys. A request that comes between the two
 * finds the row and no copy, and writes none: looking a session up only reads,
 * in our own checks and in BetterAuth's.
 *
 * A copy KV refuses to delete is logged by `copies` and does not stop the
 * others; BetterAuth asks once more for each one on its list.
 *
 * KV can go on answering with a deleted copy for up to about a minute in
 * places that had just read it. That is how KV works, and not a fault here.
 */
export async function deleteSessionCopies(
  db: Database,
  copies: Pick<SecondaryStorage, 'delete'>,
  userId: string
): Promise<void> {
  const held = await db
    .select({ token: schema.sessions.token })
    .from(schema.sessions)
    .where(
      and(
        eq(schema.sessions.userId, userId),
        // One that has ended has no copy left: KV let it go at the same time.
        gt(schema.sessions.expiresAt, new Date())
      )
    );
  for (const { token } of held) await copies.delete(token);
}
