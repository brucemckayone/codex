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

/** The fields a copy has, as the row has them now. It gains none. */
function asNow(
  copy: Record<string, unknown>,
  row: Record<string, unknown>
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(copy).map(([field, was]) => [
      field,
      field in row ? row[field] : was,
    ])
  );
}

/**
 * Put right the copy in KV of a session that was just renewed, going by the
 * rows.
 *
 * BetterAuth makes the renewed copy out of the copy before it, so somebody
 * would stay who they were when they signed in for as long as they keep
 * coming. Roles and accounts are given and taken in the rows. So once a day,
 * at the renewal, the copy is made to say what they say. With no row, or with
 * nobody left to hold it, the session ends in both places.
 *
 * A copy that cannot be checked is deleted: with none, the rows are asked.
 * A session that has no copy is given none, because it may be missing from
 * BetterAuth's own list too, and signing the other devices out goes by that.
 */
export async function renewSessionCopy(
  db: Database,
  copies: SecondaryStorage,
  token: string
): Promise<void> {
  try {
    const row = await db.query.sessions.findFirst({
      where: eq(schema.sessions.token, token),
      with: { user: true },
    });
    if (!row || row.user.deletedAt) {
      await copies.delete(token);
      await db.delete(schema.sessions).where(eq(schema.sessions.token, token));
      return;
    }
    const copy = (await copies.get(token)) as {
      session: Record<string, unknown>;
      user: Record<string, unknown>;
    } | null;
    if (!copy) return;
    await copies.set(
      token,
      JSON.stringify({
        session: asNow(copy.session, row),
        user: asNow(copy.user, row.user),
      }),
      Math.floor((row.expiresAt.getTime() - Date.now()) / 1000)
    );
  } catch {
    await copies.delete(token);
  }
}
