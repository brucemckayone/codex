/**
 * One read per request for each viewer fact (Org Home part 10.8,
 * Codex-4mxee.10.8).
 *
 * WHY. One request asked who the viewer is several times over: the org
 * layout's inside signals (`viewer-inside`), then the place's own
 * `readViewer` / `readBought` (`for-you`), each through its own
 * `createServerApi`. Counted by organization-api's own rate limiter on
 * 2026-12-16, a move to For you spent 6 calls there where 3 answer it, and
 * the `api` preset (100 a minute per person per worker) tripped after 21
 * moves, one after another, on the local stack.
 *
 * WHAT. `requestApi(event)` is `createServerApi` with the viewer-fact reads
 * memoised on THIS request's `locals`: the first caller sends the read, and
 * every later caller in the same request shares its promise, answer or
 * failure. The key is the read and its one argument (an org id, a slug or a
 * query string), so different questions never share an answer.
 * THE QUESTION GOES OUT A MOMENT AFTER IT IS ASKED, so a caller must not
 * change its `URLSearchParams` afterwards: the key says what it was, and the
 * worker would be asked what it has become.
 *
 * WHAT IT IS NOT. Nothing outlives the request and nothing is shared between
 * requests or people: the memo is a field of the request's own `locals`,
 * never KV, a cookie or module state. Each memoised read is a GET of facts no
 * load writes, and SvelteKit runs a form action before the loads, so no write
 * in the request can land between a read and its reuse.
 */
import type { Cookies } from '@sveltejs/kit';
import { createServerApi } from './api';

type Api = ReturnType<typeof createServerApi>;
type Arg = string | URLSearchParams | undefined;

/** The request parts a memoised api needs: SvelteKit's load event has them. */
export interface RequestReadsEvent {
  platform: App.Platform | undefined;
  cookies: Cookies;
  locals: App.Locals;
}

/** `createServerApi`, with this request's viewer facts read once. */
export function requestApi({
  platform,
  cookies,
  locals,
}: RequestReadsEvent): Api {
  return memoiseViewerReads(createServerApi(platform, cookies), locals);
}

/**
 * Wrap the reads a request repeats. Each wrapper looks its method up only
 * when called, so a read the api lacks fails as that read (a rejection), the
 * same as any other failed read.
 */
export function memoiseViewerReads(api: Api, locals: App.Locals): Api {
  locals.requestReads ??= new Map();
  const reads = locals.requestReads;
  const once =
    <T>(name: string, send: (arg: Arg) => Promise<T>) =>
    (arg: Arg): Promise<T> => {
      const key = `${name}(${arg === undefined ? '' : String(arg)})`;
      const held = reads.get(key);
      if (held) return held as Promise<T>;
      // Started inside a promise, so even a throw before it is sent is this
      // read's rejection, shared like an answer.
      const sent = Promise.resolve().then(() => send(arg));
      reads.set(key, sent);
      return sent;
    };
  return {
    ...api,
    org: {
      ...api.org,
      getPublicInfo: once('org.getPublicInfo', (slug) =>
        api.org.getPublicInfo(String(slug))
      ),
      isFollowing: once('org.isFollowing', (id) =>
        api.org.isFollowing(String(id))
      ),
      getMyMembership: once('org.getMyMembership', (id) =>
        api.org.getMyMembership(String(id))
      ),
      // The org's people: a piece's maker line and the org layout's sets
      // read the same page of them (Codex-4mxee.10.18 step 10). Keyed on the
      // slug AND the query, so a different page is a different read.
      getPublicCreators: (slug: string, params?: URLSearchParams) =>
        once('org.getPublicCreators', () =>
          api.org.getPublicCreators(slug, params)
        )(`${slug}?${params ?? ''}`),
    },
    access: {
      ...api.access,
      getUserLibrary: once('access.getUserLibrary', (params) =>
        api.access.getUserLibrary(params as URLSearchParams | undefined)
      ),
      // What the cards ask for: the frame's standing and a place's own.
      listPiecesOpenedByPortals: once(
        'access.listPiecesOpenedByPortals',
        (orgId) => api.access.listPiecesOpenedByPortals(String(orgId))
      ),
      // The space's portals: Explore's own read of them, on a first page, and
      // the frame's sets. The question is part of the key.
      listPublishedJourneys: (orgId, opts) =>
        once('access.listPublishedJourneys', () =>
          api.access.listPublishedJourneys(orgId, opts)
        )(`${orgId}?${JSON.stringify(opts ?? {})}`),
    },
    subscription: {
      ...api.subscription,
      getCurrent: once('subscription.getCurrent', (orgId) =>
        api.subscription.getCurrent(String(orgId))
      ),
      // The inside gate's portal-plan signal (Codex-4mxee.14), the frame's
      // and the place's.
      listMyCourseSubscriptions: once(
        'subscription.listMyCourseSubscriptions',
        (params) =>
          api.subscription.listMyCourseSubscriptions(
            params as URLSearchParams | undefined
          )
      ),
    },
    tiers: {
      ...api.tiers,
      list: once('tiers.list', (orgId) => api.tiers.list(String(orgId))),
    },
    content: {
      ...api.content,
      // The org's topics: a piece names its own from them, and the org
      // layout's sets read them too (Codex-4mxee.10.18 step 10). Public, and
      // like the rest a GET of facts no load writes.
      getPublicCategories: once('content.getPublicCategories', (orgId) =>
        api.content.getPublicCategories(String(orgId))
      ),
      // One page of the public list, by its whole question: Explore's own
      // reads of the kinds, on a first page, and the frame's sets.
      getPublicContent: once('content.getPublicContent', (params) =>
        api.content.getPublicContent(params as URLSearchParams | undefined)
      ),
    },
    account: {
      ...api.account,
      getPurchaseHistory: once('account.getPurchaseHistory', (params) =>
        api.account.getPurchaseHistory(params as URLSearchParams | undefined)
      ),
    },
  };
}
