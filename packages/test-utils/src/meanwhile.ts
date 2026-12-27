/** Two requests at once, where the second comes while the first is half done. */
import { sql } from 'drizzle-orm';
import type { Database } from './database';

export type TestTx = Parameters<Parameters<Database['transaction']>[0]>[0];

/** How long the second may take to get as far as the first. */
const AT_MOST_MS = 15_000;

/**
 * What `then` comes to, or what it is refused with, when it begins while what
 * `first` wrote is not there for anybody to see yet. `last` is what the first
 * does before it ends, with the other under way.
 *
 * Under way means held up by the first, or done: the database is asked, for a
 * second that had not begun yet would read what the first left, and prove
 * nothing about the two at once.
 */
export async function meanwhile(
  db: Database,
  first: (tx: TestTx) => Promise<unknown>,
  then: () => Promise<unknown>,
  last?: (tx: TestTx) => Promise<unknown>
): Promise<unknown> {
  let other: Promise<unknown> = Promise.resolve();
  await db.transaction(async (tx) => {
    const { rows } = await tx.execute(sql`SELECT pg_backend_pid() AS pid`);
    const mine = Number(rows[0]?.pid);
    await first(tx);
    let done = false;
    other = then()
      .catch((error) => error)
      .finally(() => {
        done = true;
      });
    const until = Date.now() + AT_MOST_MS;
    while (!done && !(await somebodyWaitsFor(db, mine))) {
      if (Date.now() > until)
        throw new Error('The second request never met the first');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await last?.(tx);
  });
  return other;
}

/** Asked beside the transaction: within one, the answer would never change. */
async function somebodyWaitsFor(db: Database, pid: number): Promise<boolean> {
  const { rows } = await db.execute(sql`
    SELECT 1 FROM pg_stat_activity
    WHERE datname = current_database() AND wait_event_type = 'Lock'
      AND ${pid}::int = ANY(pg_blocking_pids(pid)) LIMIT 1`);
  return rows.length > 0;
}
