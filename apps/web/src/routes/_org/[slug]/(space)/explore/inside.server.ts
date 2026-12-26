/**
 * What Explore is made from on a first page, for somebody inside, each read by
 * itself and handed over as it comes in. The frame brings the same in one
 * piece (`setsLater`), for the moves after this one: one slow read there, of
 * something Explore may not even show, kept the whole page on its shapes.
 *
 * Only what is the same for everybody. Who they are is the frame's to ask, and
 * comes with its sets: until then no card says how it is had.
 *
 * Nothing here rejects: a read that fails says so.
 */
import type { PieceType } from '$lib/kinds/filters';
import { PORTALS_PAGE_LIMIT } from '$lib/org-copy/sets';
import type { FirstReads } from '$lib/org-copy/views/explore';
import { readEveryPiece, readTopics } from '$lib/server/kind-view';
import type { Place } from '$lib/server/org-place';
import { logReadFailure } from '$lib/server/read-failure';

export function readForInside({
  api,
  org,
}: Pick<Place, 'api' | 'org'>): FirstReads {
  const failed = (what: string) => (error: unknown) => {
    logReadFailure(
      `Explore for somebody inside: ${what} not read`,
      { orgId: org.id },
      error
    );
    return { ok: false as const };
  };
  const kind = (contentType: PieceType) =>
    readEveryPiece(api, { orgId: org.id, contentType }).then(
      (read) => ({ ok: true as const, ...read }),
      failed(contentType)
    );
  return {
    video: kind('video'),
    audio: kind('audio'),
    written: kind('written'),
    topics: readTopics(api, org.id),
    portals: api.access
      .listPublishedJourneys(org.id, { limit: PORTALS_PAGE_LIMIT })
      .then(
        (rows) => ({ ok: true as const, value: rows ?? [] }),
        failed('portals')
      ),
  };
}
