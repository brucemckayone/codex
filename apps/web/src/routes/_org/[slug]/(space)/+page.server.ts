/**
 * The page at the org's own address — server load.
 *
 * THE PAGE PICKS ITSELF FROM WHO YOU ARE (Org Home epic 5, decision 3;
 * Codex-4mxee.5.1). Someone inside (follows, bought or a member: the
 * layout's `inside`) gets For you; everyone else gets the Front (Org Home
 * epic 12, Codex-4mxee.12.1), read by `$lib/server/front`: the page that
 * sells the org, the same for every visitor (its reads carry no session).
 * The branch is the first thing after the org read, so neither page pays
 * for the other's reads. `view` names which one the page draws.
 *
 * FOR YOU READS NOTHING HERE (part 10.10, Codex-4mxee.10.10; the lead's
 * option 1, 2026-12-17). It is drawn in the browser from the org's sets
 * (`$lib/org-copy/views/for-you` `forYouPageOf`): on a first page the frame awaits
 * the catalogue for it and streams the rest, as this load once awaited and
 * streamed its reads. This load only says which page, the time its words
 * are read at, and the picks memory the request carries. It stays, and a
 * move here still asks for it, because the Front needs a server load: its
 * kept copy is whole only once every part this load streams has settled
 * (`$lib/server/front-copy`), which a load in the browser cannot give.
 *
 * Shell + Stream (apps/web CLAUDE.md): the Front awaits its structure and its
 * SEO (catalogue, portals, counts, plans) and streams its subjects and
 * people, each `.catch()`-guarded (see `loadFront`).
 *
 * Every fan-out sits BELOW the org read (`readPlace`), so an unknown org slug
 * issues no subrequests from this load at all — see the comment on that await.
 */

import { picksMemoryIn } from '$lib/for-you/picks';
import { CACHE_HEADERS } from '$lib/server/cache';
import { loadFront } from '$lib/server/front';
import { markNotKept } from '$lib/server/front-copy';
import { readPlace } from '$lib/server/org-place';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  params: routeParams,
  setHeaders,
  parent,
  platform,
  cookies,
  locals,
  depends,
}) => {
  /*
    The org FIRST — nothing fans out until the org is known to exist. It is
    read from this request (`readPlace`, Codex-4mxee.10.8), not `parent()`, so
    a move here no longer re-runs the org layout; an org the request cannot
    answer, or an unknown slug, still goes through `parent()` and its 404.

    Every read below fans out AFTER it (Codex-kgrdp.20): the wildcard
    subdomain route makes unknown slugs the bulk of the traffic under a scan,
    and a read fired before the 404 was a subrequest and a Neon query on a
    request whose only outcome was 404, with a rejection nobody awaited.
  */
  const { org, inside } = await readPlace({
    params: routeParams,
    locals,
    platform,
    cookies,
    depends,
    parent,
  });

  // Someone inside: For you, drawn from the sets, so no worker call here and
  // none of the Front's reads. PRIVATE is safe before any await (apps/web
  // CLAUDE.md): its body is this person's own.
  if (inside) {
    setHeaders(CACHE_HEADERS.PRIVATE);
    return {
      view: 'for-you' as const,
      now: new Date().toISOString(),
      picksMemory: picksMemoryIn((name) => cookies.get(name)),
    };
  }

  // Everyone else: the Front, sent PRIVATE: its kept copy is the edge step's
  // (`$lib/server/front-copy`), and a read that fails marks the request so
  // that no copy is kept of a page that is not whole (Codex-4mxee.13.1).
  setHeaders(CACHE_HEADERS.PRIVATE);
  const front = await loadFront({
    platform,
    org,
    onFail: (part) => markNotKept(locals, part),
  });
  return { view: 'front' as const, ...front };
};
