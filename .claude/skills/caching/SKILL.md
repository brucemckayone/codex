---
name: caching
description: >
  Decision framework and workflow for implementing caching across all layers of the
  Codex platform. Use when adding, modifying, or debugging any cache — server-side KV,
  client-side localStorage, HTTP headers, version-based invalidation, or cross-device sync.
allowed-tools: Read, Grep, Glob, Bash
---

# Caching — Decision Framework & Workflow

Rewritten 2026-12-16 (Codex-wl4ab) against tip e3b82294a. **The code wins over this file.**
Claims carry a `path:line`; read that, not the prose. Fix or delete any claim the code
contradicts. Collection internals live in the `tanstack-db` skill.

> **The browser's copy (part 10.9, merged).** The browser keeps the org's catalogue and the
> person's standing in localStorage (`apps/web/src/lib/org-copy/`); a place that draws from it
> asks the server nothing on a move. Freshness is a version check on tab return or on the next
> move after five minutes, with no timers (§6). Today only Watch, Listen, Read and Browse draw
> from the copy. Lane P (part 10.10) is moving more places onto it and is unmerged; this file
> does not describe that work. Its design is written
> beside the code, in `apps/web/src/lib/org-copy/org-copy.svelte.ts`.

## 0. Read first

```
docs/caching-strategy.md                     strategy doc (517 lines; check its date against the code)
packages/cache/src/versioned-cache.ts        VersionedCache: get, getWithResult, set, invalidate, getVersion, delete
packages/cache/src/cache-keys.ts             CacheType and the COLLECTION_* key builders
packages/constants/src/limits.ts             CACHE_PRESETS (:312), CACHE_TTL (ORG_PUBLIC_INFO_* at :591, :603)
apps/web/src/lib/server/cache.ts             CACHE_HEADERS (re-exports the presets)
apps/web/src/lib/client/version-manifest.ts  getStaleKeys, resolveStaleCacheTargets, updateStoredVersions
apps/web/src/lib/collections/                client collections (tanstack-db skill)
```

`docs/caching-optimization/` does not exist; an earlier version of this skill pointed at it.

---

## 1. The layers

| Layer | Scope | Where |
|---|---|---|
| HTTP headers | per URL | `CACHE_PRESETS` via `setHeaders()` / `procedure({ policy: { cache } })` |
| Edge KV | per entity, server | `VersionedCache` (workers and the SvelteKit server) |
| Per-request memo | one request | `apps/web/src/lib/server/request-reads.ts` (§4) |
| Client collections | per person, browser | TanStack DB, localStorage or in memory |
| Version manifest | cross-device glue | localStorage `codex-versions` vs KV version keys |

SvelteKit's `depends()`/`invalidate()` is how a client re-runs a server load
(`cache:org-versions`, `cache:versions`); it is not a cache.

---

## 2. VersionedCache: the facts

Rules (root CLAUDE.md, "Server-Side KV Caching"):

- **`waitUntil` is MANDATORY on a read path.** The data-slot put is deliberately not
  awaited; workerd cancels an un-awaited promise when the response returns. Production once
  held 62 version keys and 0 data keys, a 0% hit rate (Codex-e32xz).
  `new VersionedCache({ kv, waitUntil: (p) => ctx.executionCtx.waitUntil(p) })`
  (SvelteKit: `platform.context.waitUntil`, `lib/server/org-sets.ts:144`).
- **The id comes FIRST:** `get(id, type, fetcher, { ttl })` (versioned-cache.ts:367).
  Swapping them fragments the version namespace and the write-side `invalidate(id)` never lands.
- **Never cache a class instance.** Values round-trip through JSON; a cached
  `PaginatedResult` loses its identity and `procedure()` emits `{ data }` instead of the list
  envelope. Cache `{ items, pagination }` and re-wrap.
- **Money reads are never cached.**

What the code does (read these lines before reasoning about latency):

- A `get()` is **two `kv.get` calls IN SERIES**: the version key (`readVersion`,
  versioned-cache.ts:303) then the data key (:319). Neither passes `cacheTtl`.
- KV `cacheTtl` default is **60 s, minimum 30 s** (Cloudflare KV docs, `kv/api/read-key-value-pairs`,
  checked 2026-12-16). So each read may come from a copy up to 60 s old, and a cold read goes
  to the central store.
- KV is **eventually consistent**: a write is usually visible where it was made, and "may take
  up to 60 seconds or more" elsewhere; a location that recently read a key (including a
  "not found") keeps that answer until its copy expires (`kv/concepts/how-kv-works`).
- Version keys have NO expiry; data slots have `expirationTtl = ttl` (default 600 s,
  `DEFAULT_TTL` :89). KV refuses an `expirationTtl` under 60.
- `invalidate(id)` writes a new version (`Date.now()`) and registers the put on `waitUntil`
  before awaiting (:558), so `void cache.invalidate(id)` is safe when `waitUntil` was supplied.
  The read path never writes a version key.
- KV failure degrades to the fetcher, logged at error; a fetcher failure propagates (does
  not re-run the fetcher, :420-430).
- `set(id, type, data, { ttl })` (:467) is the write-through for "I just mutated and hold the
  new value": 1 read + 1 write, and it does NOT bump the version. Call `invalidate` when
  sibling types sharing the id must go stale too.
- The org's public info is held 4 h (`ORG_PUBLIC_INFO_SECONDS`), or only **60 s**
  (`ORG_PUBLIC_INFO_PARTIAL_SECONDS`, limits.ts:603) when part of it failed and was served as
  its fallback, so one failing part makes the home page re-query the database every minute.
  Set at organization-api `routes/organizations.ts:477`.

**Found, not chosen** (perf/plan.html, "Why the first answer swings"; none is a rule):
passing a longer `cacheTtl` for write-rarely keys; collapsing the version and data reads
into one; filling the cache on publish; linking workers directly. The page records them as
causes that cannot be told apart from seven page loads and chooses none. Do not add
`cacheTtl` to `VersionedCache` on the strength of this file.

**No service bindings.** The SvelteKit server calls workers with a plain `fetch(url)` to
their public address (`apps/web/src/lib/server/api.ts:750`; `apps/web/wrangler.jsonc`
declares none). Each call is a separate worker request and may wake a cold worker.

---

## 3. Choosing a server pattern

- **Cache-aside** (default; high read/write ratio): read `cache.get(id, type, fetcher, { ttl })`;
  on mutation `waitUntil(cache.invalidate(id).catch(() => {}))`. The first reader after a
  mutation pays the database.
- **Write-through** (known writers, critical path): `cache.set(...)` from the mutation, or
  `invalidate` then re-`get` (costlier: two writes and two reads, per the doc comment on `set`).
- **TTL-only**: aggregate data with no mutation event; short TTL.
- TTL is a safety net, not the invalidation strategy. A TTL may be a function of the value
  so a fallback answer is kept briefly (types.ts:25).
- Blocking `await cache.invalidate()` only when the next read in the SAME request must miss.

## 4. A request must not fan out

`procedure()` enforces `policy.rateLimit`. Omitted means the **`api` preset: 100 requests a
minute per person per worker**, not unlimited; `auth: 'worker'` is exempt (root CLAUDE.md).
So a page's reads must not multiply. Measured 2026-12-16 (perf-e10f part 10.8): a move to
For you made 6 calls to organization-api where 3 answer it, and the limiter tripped after 21
moves; 10.8 brought six signed-in moves from 63 to 38 calls and the limit from 21 to 40 moves.
The mechanisms, both enforced:

- `apps/web/src/lib/server/request-reads.ts`: `requestApi(event)` memoises the viewer reads
  (`org.getPublicInfo`, `org.isFollowing`, `org.getMyMembership`) on this request's `locals`
  (`locals.requestReads`). Nothing outlives the request; never KV, a cookie or module state.
- `apps/web/src/lib/server/org-place.ts`: a place under the org layout reads its org and the
  inside signals through the request, **never `parent()`** (a `parent()` await re-runs every
  layout above it, ~0.5 s and six worker calls per move). A census test enforces it for
  every place: `routes/_org/[slug]/(space)/__tests__/places-read-the-request.test.ts:133`.

---

## 5. HTTP headers (verified current)

Presets come from `CACHE_PRESETS` (@codex/constants, limits.ts:312), one vocabulary for workers
and apps/web. Never hand-write a `Cache-Control`; `scripts/checks/check-data-access-contract.mjs`
rejects it. Ask "would two different viewers get the same bytes?":

| Body | Preset | Value |
|---|---|---|
| identical for every viewer | `public` | `public, max-age=60, s-maxage=60` |
| crawler-read document | `static` | `public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400` |
| content-addressed asset | `asset` | `public, max-age=3600, s-maxage=86400` |
| MAY differ per viewer | `per-viewer` | `public, max-age=0, no-cache` |
| authenticated / personalised (default) | `private` | `private, no-cache` |
| per-request body (presigned URL) | `fresh` | `private, no-store` |

**Never put an `s-maxage` on a body that can vary by viewer:** shared caches key on URL, never
Cookie. (`DYNAMIC_PUBLIC_REVALIDATE` was deleted for exactly this; reproduced in CI 2026-05-28.)
Decision rule: if the load reads `locals.user`, `locals.userId` or `locals.session` and it
changes the response, use `per-viewer` or `private`.

Workers declare it on the policy: `procedure({ policy: { auth: 'none', cache: 'public' } })`
(`cache?: CachePresetName`, worker-utils `procedure/types.ts:329`). `auth: 'required' |
'worker' | 'platform_owner'` may only be `private`/`fresh`; `auth: 'optional'` may be `public`
only with `variesBySession: false` (:346). Share a policy with `satisfies ProcedurePolicy`,
never `: ProcedurePolicy`. Never set `Cache-Control` in both a layout and its child page.

## 6. Client side and cross-device sync

- Collections, hydration and the exact per-collection flow: see the `tanstack-db` skill §5.
- Collections are `undefined` on the server; `queryClient` is too (query-client.ts).
- Light scalar state: `followingStore` (`lib/client/following.svelte.ts`): `hydrate()` is a no-op
  when a value exists, so server data cannot overwrite an optimistic click (:81-85).
- **The org copy** (`lib/org-copy/org-copy.svelte.ts`): two sets per org id in localStorage, the
  catalogue (`codex-org-catalogue`, public) and the standing (`codex-org-standing`, this
  person's, cleared on an identity change). `take()` never replaces a newer copy with an older
  read, nor a good copy with a failed one. Filled on arrival from the org layout's awaited
  `sets` (`lib/server/org-sets.ts` `readOrgSets`), refreshed with `orgCopy.refresh`. It has no
  timers. Details and the places that read it: `tanstack-db` skill §5.
- **The version manifest connects KV to the browser.** `lib/server/org-sets.ts:101`
  `orgVersionKeys` lists the keys (pieces, topics, portals, people, plans, config, and for a
  signed-in person library and subscription); `readOrgVersions` (:134) reads them with
  `getVersion`. The client (`_org/[slug]/+layout.svelte` `applyVersions`, :495) diffs them
  (`getStaleKeys`), maps them by exact key (`resolveStaleCacheTargets`, version-manifest.ts:106)
  and refreshes only the set whose version moved. A key missing from the stored manifest, or a
  null server version, is NOT stale.
- **When it checks:** on arrival (the frame's load carries the versions), on a return to the
  tab at most once a minute (`TAB_RETURN_CHECK_GAP_MS`, layout :546), and on the next move once
  five minutes have passed (`MOVE_CHECK_GAP_MS`, :548). The check is its own small read
  (`readOrgVersionsNow`, `lib/remote/org-sets.remote.ts:34`: KV only, no worker call), not a
  re-run of the frame. No timer, no poll: an open tab nobody returns to or moves in asks nothing.
  A moved `plans`, `config` or `portals` version re-runs the frame itself
  (`invalidate('cache:org-versions')`, :504).
- The (platform) layout is unchanged: library key only, `invalidate('cache:versions')` on tab
  return (`(platform)/+layout.svelte:36-57`).
- Update the stored versions only AFTER invalidating.
- The state a person owns is cleared on an identity change by
  `lib/client/user-scoped-state.ts` (`USER_SCOPED_LOCAL_KEYS`), not by version-manifest.ts.

## 7. Await vs stream (SvelteKit loads)

Await what the first paint and SEO need (`<svelte:head>`, page structure); stream the rest as
bare promises with `.catch()` on every one and `{#await}` skeletons (root CLAUDE.md "Shell +
Stream"). The org layout streams the versions (`_org/[slug]/+layout.server.ts:121-132`) and awaits the sets. A stale-promise guard for
personalised streamed data was recommended by an earlier version of this skill and NOT
re-verified; check how the page you touch handles a navigation race.

---

## 8. Anti-patterns

| Anti-pattern | Why | Instead |
|---|---|---|
| Hard-delete KV keys on mutation | must enumerate keys | bump the version (`invalidate`) |
| TTL as the only invalidation | stale for the window | explicit invalidation, TTL as backstop |
| Read path without `waitUntil` | the cache write is cancelled, 0% hit rate | pass `waitUntil` |
| `get(type, id, ...)` | version namespace fragments | id first |
| Caching a `PaginatedResult` | loses its identity | cache `{ items, pagination }` |
| Caching a money read | wrong price/balance | never |
| A shared preset on a viewer-varying body | CDN serves one viewer's HTML to another | `per-viewer` or `private` |
| A place awaiting `parent()` | re-runs the org layout's reads every move | `org-place.ts` + `requestApi` |
| New reads per page with no memo | `api` preset is 100/min per person | memoise per request |
| `collection.update(key, () => item)` (WRONG) | silent no-op (tanstack-db §2) | `upsert()` or mutate the draft |
| Stripe success URL to a page reading webhook-written rows | the redirect beats the webhook | a verify-before-handoff page (`/checkout/success`, `/subscription/success`) |
| "Already acquired" dedup on `status='completed'` only | pending rows slip through | include `pending` |
| A new preset on a route without the worker's `ratelimits` binding | rate limit fails open and logs on every request | add the binding in the same change |

## 9. Debugging stale data

1. HTTP: look at `Cache-Control` in devtools; a signed-in user seeing anonymous HTML after
   login is a shared preset on a viewer-varying body (§5).
2. KV: did the mutation call `invalidate` (or `set`) inside `waitUntil`? Remember a second
   location can serve the old copy for ~60 s (§2), and a fallback-served org info for 60 s.
3. Version: is the key in `orgVersionKeys` AND in `resolveStaleCacheTargets`? An unmapped key
   warns in dev and is dropped in prod.
4. Client: did `applyVersions` run (`+layout.svelte:495`), did the loader reconcile (upsert
   by mutating the draft, delete the missing)?
5. After a Stripe redirect, the destination reads rows the webhook has not yet written.

## 10. Workflow for a new cached feature

Classify (who reads, who writes, how stale, first paint?) → server pattern (§3) → headers (§5)
→ per-request reads (§4) → await/stream (§7) → client collection if it is a person's own
(tanstack-db) → version key only if cross-device freshness matters (tanstack-db §6) → test:
mutate on one device, return to the tab on another.
