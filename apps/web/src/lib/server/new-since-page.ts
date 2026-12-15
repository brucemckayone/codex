/**
 * New since you were last here, its own page (Codex-4mxee.10.5; prototype H
 * `view=new`): everything that came in since this person's last visit, for
 * someone inside.
 *
 * The same reads as For you's row (epic 3's): the visit row says where
 * "since" starts (recording this load as part of the same visit), and the
 * public list, strictly after it, gives what came in. The row reads its first
 * twelve; this page reads them all, page by page (`readEveryPiece`), up to
 * `NEW_SINCE_PAGE_CAP`, so its count is the row's and the bar's.
 *
 * Both reads are AWAITED, side by side: the heading's "since" and count and
 * the grid are the page, and each card's line (Free, Buy, Included) is in it
 * from the first paint, as Watch's are. Each settles to `{ ok }` where it is
 * made. A failed read is `{ ok: false }`, never an empty list: the page keeps
 * its box and says it did not load.
 */
import type { NewSinceList, NewSincePageData } from '$lib/new-since/page';
import { logger } from '$lib/observability';
import type { createServerApi } from './api';
import { readCardAccess, readVisitSince, settle } from './for-you';
import { readEveryPiece } from './kind-view';

type Api = ReturnType<typeof createServerApi>;

/** The most the page reads: four of the public list's pages. */
export const NEW_SINCE_PAGE_CAP = 200;

async function readNewSinceList(
  api: Api,
  orgId: string,
  now: Date
): Promise<NewSinceList> {
  const since = await readVisitSince(api, orgId, now);
  const read = await readEveryPiece(
    api,
    { orgId, publishedAfter: since.from },
    NEW_SINCE_PAGE_CAP
  );
  return { ...since, ...read };
}

export async function loadNewSincePage(
  api: Api,
  orgId: string,
  now: Date
): Promise<NewSincePageData> {
  const access = settle('new-since-page:access', orgId, () =>
    readCardAccess(api, orgId)
  );
  const list = readNewSinceList(api, orgId, now).then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => {
      logger.warn('New since: the list was not read', {
        orgId,
        error: error instanceof Error ? error.message : String(error),
      });
      return { ok: false as const };
    }
  );
  const [newSince, cards] = await Promise.all([list, access]);
  return { newSince, access: cards, now: now.toISOString() };
}
