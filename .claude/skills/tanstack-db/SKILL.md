---
name: tanstack-db
description: >
  Implement TanStack DB collections, live queries, mutations, and optimistic updates
  correctly in the Codex SvelteKit app. Use when adding a new collection, writing a
  live query, wiring up mutations, hydrating SSR data, or extending the TanStack DB
  layer in apps/web.
allowed-tools: Read, Grep, Glob, Bash
---

# TanStack DB — Codex Implementation Guide

Rewritten 2026-12-16 (Codex-wl4ab) against the tip e3b82294a. **The code wins over this
file.** Where a claim is cheap to check, it has a `path:line`; read that, not the prose.
If you find a claim here that the code contradicts, fix or delete it in the same change.

**Installed versions** (apps/web/package.json, lockfile): `@tanstack/db` 0.5.25,
`@tanstack/svelte-db` 0.1.68, `@tanstack/query-db-collection` 1.0.22,
`@tanstack/query-core` 5.90.20. App code imports `createCollection` and
`localStorageCollectionOptions` from `@tanstack/db` (library.ts:14); `@tanstack/svelte-db`
re-exports all of `@tanstack/db` and adds `useLiveQuery`, but **only the SSR wrapper below
is used for `useLiveQuery`**.

> **The browser's copy of the org (part 10.9, merged).** `apps/web/src/lib/org-copy/` holds
> the org's catalogue and the person's standing in localStorage, outside TanStack DB: see
> §5. Today only Watch, Listen, Read and Browse draw from it. Lane P (part 10.10) is moving
> more places onto it and is NOT merged; this file does not describe that work. Its design is
> written beside the code, in `apps/web/src/lib/org-copy/org-copy.svelte.ts`.

---

## 0. Where things are

```
apps/web/src/lib/collections/
  index.ts              barrel (what is and is not exported: read it)
  query-client.ts       QueryClient singleton, browser-only (staleTime 5 min, gcTime 30 min, retry 3)
  hydration.ts          COLLECTION_KEYS, hydrateCollection/IfNeeded, isCollectionHydrated, invalidateCollection
  library.ts            libraryCollection (localStorage 'codex-library'), loadLibraryFromServer, optimistic mark* helpers
  saved.ts              savedCollection ('codex-saved'), loadSavedFromServer
  progress.ts           progressCollection ('codex-playback-progress'), mergeServerProgress, completions
  progress-sync.ts      flush loop + visibility + pagehide beacon
  subscription.ts       subscriptionCollection ('codex-subscription') + orgCoursePlansCollection ('codex-org-course-plans')
  dismissals.ts         dismissalCollection ('codex-dismissals')
  content.ts            getContentCollection(orgId): QueryClient-backed, one per org
  purge-collection.ts   purgeLocalCollection: identity-change reset helper
  use-live-query-ssr.ts SSR-safe useLiveQuery wrapper
apps/web/src/lib/client/version-manifest.ts   getStaleKeys, resolveStaleCacheTargets, updateStoredVersions
apps/web/src/lib/client/user-scoped-state.ts  USER_SCOPED_LOCAL_KEYS (the key inventory), registerUserScopedReset
```

---

## 1. Which collection type

Only two kinds exist in the app today:

| Kind | Use for | Example |
|---|---|---|
| `localStorageCollectionOptions` | this person's data, kept across visits | library.ts:65, progress.ts:99, subscription.ts, saved.ts:30, dismissals.ts |
| `queryCollectionOptions` (`@tanstack/query-db-collection`) | public, server-owned data, in memory only | content.ts:28 (`['content', orgId]`) |

`localOnlyCollectionOptions`, `createOptimisticAction`, `createTransaction`,
`liveQueryCollectionOptions` and `createLiveQueryCollection` exist in the library (checked
as exports of `@tanstack/db` 0.5.25) but **no file in apps/web uses them today**. Use them
if you need them, and read the library docs (Context7 `/tanstack/db`) rather than trusting
a snippet in this file. **`queryOnce` is NOT exported by `@tanstack/db` 0.5.25**: an earlier
version of this skill documented it; do not use it.

---

## 2. Non-negotiable rules

**Collections are `undefined` on the server.** Workers share an isolate across requests, so
a module-level collection would leak between people. Pattern: `browser ? createCollection(...)
: undefined` (library.ts:65, query-client.ts:34). `getContentCollection` returns `undefined`
when `queryClient` is (content.ts:62). Guard every call: `if (!collection) return`.

**Every localStorage collection registers a purge**, or the previous user's rows stay in
memory after an identity change:
`registerUserScopedReset(() => purgeLocalCollection(myCollection))` (library.ts:76). Also add
its `storageKey` to `USER_SCOPED_LOCAL_KEYS` (user-scoped-state.ts:106). The old
`CODEX_STORAGE_KEYS` in version-manifest.ts no longer exists; that list moved.

**`update(key, cb)` — `cb` MUST MUTATE THE DRAFT. A returned value is discarded.**
`update(key, () => item)` touches no property, records no change, and is a SILENT NO-OP
(`@tanstack/db` 0.5.25 `collection/mutations.js:194-232`: `withChangeTracking`, then a
mutation is dropped when `Object.keys(itemChanges).length === 0`). Upsert with:

```typescript
if (collection.state.has(key)) {
  collection.update(key, (draft) => { Object.assign(draft, item) })
} else {
  collection.insert(item)
}
```

The correct form is library.ts:177-181 (with the history in the comment above it) and
saved.ts:82. `Object.assign` only adds/overwrites keys; if the shape can DROP keys, use
`delete(key)` + `insert(item)`. Passing an object instead of a callback also fails (Context7,
`/tanstack/db` docs, the version served was 0.5.33).

**WRONG, never write it:** `collection.update(key, () => item)`. Four such upserts shipped
(membership tier, course plans, library hydration, a dismissal's time) and never changed
a held row; Codex-vx6dk fixed them. To write a whole row use `upsert(collection, key, item)`
(`collections/upsert.ts:32`: inserts if absent, else assigns every key, writing a dropped
key as `undefined`). A census, `collections/no-returning-update.test.ts`, fails on the
returning form.

**Use the SSR-safe `useLiveQuery` from `$lib/collections`**, never `@tanstack/svelte-db`'s
directly (use-live-query-ssr.ts:118: on the server it returns `{ data: ssrData ?? [] ,
isLoading: false, ... }`, on the client it calls the real one). Signature:
`useLiveQuery(queryFn, deps?, { ssrData })` or `useLiveQuery(collection, { ssrData })`.
Note the client branch forwards `deps` only; `ssrData` is ignored client-side.

**No `$` prefix** on the result (`query.data`, `query.isLoading`): the Svelte 5 adapter
returns getter properties. The return shape in 0.1.68 is
`{ state, data, collection, status, isLoading, isReady, isIdle, isError, isCleanedUp }`.
There is no `isEnabled`; a `queryFn` returning `undefined`/`null` disables the query
(useLiveQuery.svelte.js:58-63) but nothing named `isEnabled` reports it.

**Library items key on `content.id`** (library.ts:66 `getKey`), progress on `contentId`,
subscription on `organizationId`, saved on `content.id`. A key can never change: update
throws `KeyUpdateNotAllowedError`.

---

## 3. Adding a localStorage collection

Copy the shape of `saved.ts` (the newest, smallest complete one):

1. `export const xCollection = browser ? createCollection<T, string>(localStorageCollectionOptions({ storageKey, getKey })) : undefined`
2. `registerUserScopedReset(() => purgeLocalCollection(xCollection))` and add the key to
   `USER_SCOPED_LOCAL_KEYS`.
3. A `loadXFromServer()` that fetches the WHOLE set (page to exhaustion: see
   `fetchEntireLibrary`, library.ts:108, and why: a one-page fetch makes the reconcile
   delete everything past page 1), upserts with the draft form above, and deletes keys the
   server no longer lists. Resolve `true`/`false`, log and never throw (library.ts:144).
4. Export from `collections/index.ts` ONLY what pages import (the barrel does not export
   `savedCollection`, `dismissalCollection` or the mark* helpers; they are imported by path).
5. If it must refresh when another device changes it: it needs a server version key and a
   branch in `resolveStaleCacheTargets` (see §6). Otherwise it refreshes only when its own
   page calls its loader.
6. A schema change to persisted rows needs a version stamp and a migration BEFORE the
   collection is created (library.ts:59, `lib/library/schema-version.ts`).

`hydration.ts` today knows only `'library'`, `'subscription'` and `{ kind: 'content', orgId }`
(hydration.ts:41-56). Saved is reloaded inside `invalidateCollection('library')`
(hydration.ts:150), not as its own target. Adding a target means editing `COLLECTION_KEYS`,
`CollectionTarget`, and all of `hydrateCollection`, `isCollectionHydrated`,
`invalidateCollection`.

## 4. The content (QueryClient) collection

`getContentCollection(orgId)` (content.ts:49) is a per-org FACTORY with a `Map` of instances
(collection identity must be stable for live-query subscriptions). Key `['content', orgId]`;
the org id in the key is what stops one org's catalogue appearing in another's. It
fetches `listContent({ organizationId, status: 'published' })` (content.ts:31). The
catalogue is whatever that call returns, NOT a fixed page.

Library behaviour for `queryCollectionOptions` (query-db-collection 1.0.22 `query.js:497-513`):
after `onInsert/onUpdate/onDelete` resolves a refetch runs unless the handler returns
`{ refetch: false }`. `utils` offers `refetch`, `writeInsert/Update/Delete/Upsert`,
`writeBatch`, `isError`, `lastError`, `clearError`. A `queryFn` result is the FULL truth:
rows not in it are deleted. There are no write handlers on the content collection today
(it is read-only to the client).

## 5. Hydration: what the code actually does

There is no single "SSR then onMount hydrate" rule. Per collection:

| Data | How it reaches the browser |
|---|---|
| Library | NOT hydrated from SSR. `ssrData` is `[]` on the library page; `loadLibraryFromServer()` runs on mount ((platform)/library/+page.svelte:68, _org/[slug]/(space)/library/+page.svelte:114) and the SSR sidebar History calls it when the browser has none. |
| Content collection (`['content', orgId]`) | Only `/explore` uses it: `hydrateCollection` ALWAYS overwrites, on mount and when its result signature changes (explore/+page.svelte:82-103). Nothing calls `hydrateIfNeeded` any more; it stays exported for localStorage-backed data. |
| Org catalogue + standing (Watch, Listen, Read, Browse) | NOT a TanStack collection: the org copy, below. |
| Subscription | Not hydrated. `loadSubscriptionFromServer(orgId, slug)` from the org layout, only when the browser has no row for this org (_org/[slug]/+layout.svelte:632), plus on a stale `subscription` version (:513). |
| Progress | Local first; `mergeServerProgress(contentId)` when a player opens; completions via `loadCourseCompletionsFromServer(records)` on the journey pages. |
| Following | Not a collection: `followingStore` (lib/client/following.svelte.ts). |

`hydrateIfNeeded` is for data where the localStorage copy is the source of truth; for server
truth use `hydrateCollection` (comment at hydration.ts:115-120).

### The org copy (`lib/org-copy/`, part 10.9)

A plain Svelte 5 `$state` module, not a TanStack collection (`org-copy.svelte.ts:62-63`).
It keeps two sets per org id in localStorage: the catalogue (`codex-org-catalogue`, public,
survives a sign-out) and the standing (`codex-org-standing`, this person's; it is in
`USER_SCOPED_LOCAL_KEYS`, user-scoped-state.ts:180, and `registerUserScopedReset` empties it,
org-copy.svelte.ts:69-71). Set shapes: `lib/org-copy/sets.ts` (`OrgCatalogue`, `OrgSets`).
- `orgCopy.take(sets)` (:134) stores sets the server read, never over a NEWER copy (each
  carries the server time `at`), and a failed read never replaces a good one.
- `orgCopy.sets(orgId)` (:117) is reactive; `has`, `failed`, and `refresh(org, parts)` (:145,
  one read at a time per org and set; resolves `true` only if every set was readable).
- Filled on arrival by the org layout (`+layout.svelte:128-140` takes `data.sets`, which
  `+layout.server.ts` reads for someone inside via `lib/server/org-sets.ts` `readOrgSets`),
  and refreshed by a version check. NO TIMERS in it.
- Read today by Watch, Listen and Read (`(space)/[kind=kind]/+page.svelte:36`, drawn through
  `kindViewOf`) and Browse (`(space)/browse/+page.ts:24`). Those two places have NO server
  load, so a move to them asks the server nothing (`apps/web/e2e/org/moves.spec.ts` holds that);
  only an empty copy asks, once (`[kind=kind]/+page.ts`). Other places still read the
  server. Lane P (part 10.10) is moving more places onto the copy and is unmerged.

## 6. Staleness and the version manifest (org layout)

Server: `+layout.server.ts` `depends('cache:org-versions')` (:64) and
`readOrgVersions` in `lib/server/org-sets.ts:134`, which reads, via
`VersionedCache.getVersion`, every key `orgVersionKeys` lists (:101): pieces, topics,
portals, people, plans, config, and for a signed-in person library and subscription. The
layout streams it as a bare promise (:121-132).

Client, `_org/[slug]/+layout.svelte`: `applyVersions(versions, fresh)` (:495) runs
`getStaleKeys` against localStorage `codex-versions`, maps keys to targets by EXACT key
(`resolveStaleCacheTargets`, version-manifest.ts:106; targets `content`, `library`,
`subscription`, `topics`, `portals`, `people`, `plans`, `config`), then: a moved
`content`/`topics` refreshes the org copy's catalogue, a moved `library`/`subscription`
refreshes its standing (`orgCopy.refresh`, :525) and the matching collection
(`invalidateCollection`, `loadSubscriptionFromServer`, :510-514); a moved `plans`,
`config` or `portals` re-runs the frame (`invalidate('cache:org-versions')`, :504,
only when `fresh` is false). `updateStoredVersions` runs only once the refresh succeeded.
A missing stored key or a null server version is NOT stale.

When a check runs: the frame's own load on arrival (`$effect` on `data.versions`, `fresh`
true); a return to the tab, at most once a minute (`TAB_RETURN_CHECK_GAP_MS`, :546); and
the next move once five minutes have passed since the last check (`MOVE_CHECK_GAP_MS`,
:548, in `afterNavigate`, :566-569). NO timer or poll. Each check is its own small read,
`readOrgVersionsNow` (`lib/remote/org-sets.remote.ts:34`), not a re-run of the frame. The
(platform) layout is unchanged: library key only, `invalidate('cache:versions')` on tab
return (`(platform)/+layout.svelte:36-57`).

Adding a version key = new `CacheType` builder, a server bump on mutation, an entry in
`orgVersionKeys` (reads it) and in `resolveStaleCacheTargets` (otherwise it warns in dev
and is silently dropped in prod), and a branch in `applyVersions`.

## 7. Progress sync

`initProgressSync(userId)` (progress-sync.ts:143) is idempotent per user and is called from
BOTH the (platform) layout (`+layout.svelte:68`) and the org layout (`+layout.svelte:642`),
both through a dynamic import, which never nest. It flushes unsynced rows every **120 s** (`SYNC_INTERVAL_MS`, progress-sync.ts:24; local
writes are more frequent), on `visibilitychange`, and on `pagehide` with
`navigator.sendBeacon('/api/progress-beacon')` (`pagehide`, not `beforeunload`, so bfcache
stays on). Do not add another sync loop. (The version check has no timer; this flush is the loop.)
Conflict rule in `mergeServerProgress`: unsynced local wins; a synced row takes the
server's if its position is further.

## 8. Optimistic writes the app already does

`library.ts` mark* helpers (`markDismissed`, `markFinished`, `markHistoryCleared`,
`markPracticeDone`) mutate the draft immediately and return an **undo** that restores the
old value only if nothing wrote the row since (library.ts:`undoFor`). The caller rolls back
on a refused server write. Prefer this "write, call, undo on refusal" shape; it needs no
`createOptimisticAction`. Array form `update([keys], (drafts) => …)` writes many rows once.

## 9. Query builder and library reference

Operators and builder methods are the library's; read Context7 `/tanstack/db` for the
current set. Exports verified present in `@tanstack/db` 0.5.25: `eq gt gte lt lte like ilike
inArray isNull isUndefined and or not upper lower length concat add coalesce count sum avg
min max`. The app's barrel re-exports only `eq gt gte lt lte not or`
(collections/index.ts:15-23); import others from `@tanstack/db`. Real queries to copy:
`libraryCollection` ordered by `item.progress?.updatedAt` ((platform)/library/+page.svelte:41).
Not verified in this rewrite: join/`findOne`/`distinct` restrictions, `$synced`/`$origin`
virtual props. Check the library docs before relying on them.

## 10. Gotchas

| Gotcha | Fix |
|---|---|
| `update(key, () => item)` (WRONG) | silent no-op; mutate the draft or call `upsert()` (§2) |
| Fetching one page of a "whole" set | the reconcile deletes the rest; fetch to exhaustion |
| `useLiveQuery` from `@tanstack/svelte-db` in a page | use `$lib/collections` |
| Collection not purged on identity change | `registerUserScopedReset` + `USER_SCOPED_LOCAL_KEYS` |
| `queryFn` returning `[]` on a failed read | deletes every row; throw instead |
| A new version key with no `resolveStaleCacheTargets` entry | dropped silently in prod |
| `$state` proxies compared by reference | compare a signature (explore/+page.svelte:98) |
| Unit tests on a collection | files `collections/*.test.ts`; the repo's own pattern is the reference |

## 11. Checklist for a new collection

```
[ ] browser-guarded createCollection, getKey, storageKey
[ ] registerUserScopedReset + USER_SCOPED_LOCAL_KEYS
[ ] loadXFromServer: whole set, draft-mutating upsert, delete the missing, true/false
[ ] import path decided (barrel only if pages need it)
[ ] hydration.ts target ONLY if invalidateCollection must reach it
[ ] version key + resolveStaleCacheTargets entry ONLY if cross-device freshness matters
[ ] persisted-shape change? schema version stamp first
[ ] SSR: page renders without JS (ssrData or server data drawn)
[ ] a whole-row write goes through upsert(), never update(key, () => item)
[ ] data an org place draws for someone inside: is it in the org copy (§5)? Check part 10.10's state first
```
