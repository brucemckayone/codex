/**
 * Library Remote Functions
 *
 * Server-side functions for user library and playback access.
 * Uses `query()` for cached reads and `command()` for mutations.
 *
 * The user library contains:
 * - Purchased content
 * - Free content the user has accessed
 * - Playback progress for each item
 */

import { VIDEO_PROGRESS } from '@codex/constants';
import {
  clearOrgHistorySchema,
  listSavedItemsSchema,
  listUserLibrarySchema,
} from '@codex/validation';
import { z } from 'zod';
import { command, getRequestEvent, query } from '$app/server';
import { logger } from '$lib/observability';
import { createServerApi } from '$lib/server/api';
import { logReadFailure } from '$lib/server/read-failure';
import {
  CONTINUE_WATCHING_LIMIT,
  type ContinueWatchingItem,
  selectContinueWatching,
} from '$lib/utils/continue-watching';
import { type WhyNot, whyNot } from './why-not';

// ─────────────────────────────────────────────────────────────────────────────
// User Library Query
// ─────────────────────────────────────────────────────────────────────────────

// The worker's own filter fields (`listUserLibrarySchema`), each `unwrap()`ped
// off its default: the same names and values by construction, and a filter
// left unset is not sent, so the worker applies its own default.
const workerFilters = listUserLibrarySchema.shape;

const libraryQuerySchema = z
  .object({
    page: z.number().int().positive().optional(),
    limit: z.number().int().positive().max(100).optional(),
    organizationId: workerFilters.organizationId,
    filter: workerFilters.filter.unwrap(),
    sortBy: workerFilters.sortBy.unwrap(),
    contentType: workerFilters.contentType.unwrap(),
    accessType: workerFilters.accessType.unwrap(),
    search: workerFilters.search.unwrap(),
  })
  .optional();

/**
 * Get user's library (purchased + free content)
 *
 * Usage:
 * ```svelte
 * {#await getUserLibrary()}
 *   <LibrarySkeleton />
 * {:then library}
 *   {#each library.data as item}
 *     <LibraryItem {item} />
 *   {/each}
 * {/await}
 * ```
 */
export const getUserLibrary = query(libraryQuerySchema, async (params) => {
  const { platform, cookies, locals } = getRequestEvent();

  // Short-circuit for unauthenticated requests. The client refreshes the
  // library on version-bump / visibility events (see loadLibraryFromServer),
  // which can fire for a guest mid-redirect to /login. Without this guard the
  // access call 401s and surfaces as a "Failed to refresh library" error.
  // A guest simply has an empty library.
  if (!locals.user) {
    return {
      items: [],
      pagination: {
        page: 1,
        limit: params?.limit ?? 20,
        total: 0,
        totalPages: 0,
      },
    };
  }

  const api = createServerApi(platform, cookies);

  // Every key of the schema is the worker's query name, so each set value is
  // forwarded as is. A blank search (trimmed to '') is not a filter.
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') {
      searchParams.set(key, String(value));
    }
  }

  return api.access.getUserLibrary(
    searchParams.toString() ? searchParams : undefined
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Saved (Codex-4mxee.3.2): the person's Saved, with the account
// ─────────────────────────────────────────────────────────────────────────────

const savedQuerySchema = z
  .object({
    page: z.number().int().positive().optional(),
    limit: z.number().int().positive().max(100).optional(),
    organizationId: listSavedItemsSchema.shape.organizationId,
  })
  .optional();

/**
 * The person's Saved, newest first: only pieces they may still see. A guest
 * has none (no throw), as `getUserLibrary`. Read by the Saved store
 * (`$lib/collections/saved.ts`), which pages through it.
 */
export const getSavedItems = query(savedQuerySchema, async (params) => {
  const { platform, cookies, locals } = getRequestEvent();
  if (!locals.user) {
    return {
      items: [],
      pagination: {
        page: 1,
        limit: params?.limit ?? 20,
        total: 0,
        totalPages: 0,
      },
    };
  }

  const api = createServerApi(platform, cookies);
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined) searchParams.set(key, String(value));
  }
  return api.access.getSavedItems(
    searchParams.toString() ? searchParams : undefined
  );
});

/** Save a piece to the person's Saved. 404 for a piece they may not see. */
export const saveItem = command(z.string().uuid(), async (contentId) => {
  const { platform, cookies } = getRequestEvent();
  return createServerApi(platform, cookies).access.saveItem(contentId);
});

/** Remove a piece from the person's Saved. */
export const unsaveItem = command(z.string().uuid(), async (contentId) => {
  const { platform, cookies } = getRequestEvent();
  return createServerApi(platform, cookies).access.unsaveItem(contentId);
});

// ─────────────────────────────────────────────────────────────────────────────
// Streaming URL Query
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Get streaming URL for content
 *
 * Returns a signed URL for accessing the content stream.
 * The URL is time-limited and tied to the user's session.
 *
 * Usage:
 * ```svelte
 * {#await getStreamingUrl(contentId)}
 *   <VideoPlayerSkeleton />
 * {:then { url, expiresAt }}
 *   <VideoPlayer src={url} />
 * {/await}
 * ```
 */
export const getStreamingUrl = query(z.string().uuid(), async (contentId) => {
  const { platform, cookies } = getRequestEvent();
  const api = createServerApi(platform, cookies);
  return api.access.getStreamingUrl(contentId);
});

// ─────────────────────────────────────────────────────────────────────────────
// Refresh Streaming URL (client-callable)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Shape returned by `refreshStreamingUrl`. Mirrors `StreamingUrlResponse`
 * minus `contentType` — callers already know the content type from their
 * page data; the player only needs the URLs + expiry.
 */
interface RefreshStreamingUrlResult {
  streamingUrl: string;
  waveformUrl: string | null;
  expiresAt: string;
}

/**
 * Refresh the signed streaming URL for a piece of content.
 *
 * Unlike {@link getStreamingUrl}, this is intended to be called from the
 * browser at runtime when the existing URL's signature has expired — HLS.js
 * saw a 403 on a segment fetch, or Safari native HLS surfaced
 * MEDIA_ERR_NETWORK. The server re-runs the access check and returns a
 * freshly signed URL with a new `expiresAt`.
 *
 * Declared as a `query()` rather than `command()` because the underlying
 * access check is idempotent and does not mutate state. Callers that need
 * to force a server round-trip can use the query cache's `refresh()`
 * mechanism; in practice the Video/AudioPlayer call this fresh every time
 * they need a new URL.
 */
export const refreshStreamingUrl = query(
  z.string().uuid(),
  async (contentId): Promise<RefreshStreamingUrlResult> => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);
    const result = await api.access.getStreamingUrl(contentId);
    return {
      streamingUrl: result.streamingUrl,
      waveformUrl: result.waveformUrl,
      expiresAt: result.expiresAt,
    };
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// Playback Progress Query
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Normalized progress data returned from getPlaybackProgress
 */
interface NormalizedProgress {
  positionSeconds: number;
  durationSeconds: number;
  completed: boolean;
  updatedAt: string | null;
  /** Absent when nothing was read, or from an older worker. */
  restarts?: number;
}

/**
 * Get playback progress for content
 *
 * Returns normalized progress data (unwraps the API response).
 *
 * Usage:
 * ```svelte
 * {#await getPlaybackProgress(contentId)}
 *   <!-- Default to start -->
 * {:then progress}
 *   <VideoPlayer startAt={progress.positionSeconds} />
 * {/await}
 * ```
 */
export const getPlaybackProgress = query(
  z.string().uuid(),
  async (contentId): Promise<NormalizedProgress> => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);

    try {
      const response = await api.access.getProgress(contentId);
      // Unwrap the progress from the response
      if (response?.progress) {
        return {
          positionSeconds: response.progress.positionSeconds,
          durationSeconds: response.progress.durationSeconds,
          completed: response.progress.completed,
          updatedAt: response.progress.updatedAt,
          restarts: response.progress.restarts,
        };
      }
      // No progress saved yet
      return {
        positionSeconds: 0,
        durationSeconds: 0,
        completed: false,
        updatedAt: null,
      };
    } catch {
      // Return default progress if none exists or on error
      return {
        positionSeconds: 0,
        durationSeconds: 0,
        completed: false,
        updatedAt: null,
      };
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// Save Playback Progress Command
// ─────────────────────────────────────────────────────────────────────────────

const saveProgressSchema = z.object({
  contentId: z.string().uuid(),
  positionSeconds: z.number().min(0),
  durationSeconds: z.number().positive(),
  /** How often it had been started again, where this browser has been told. */
  restarts: z.number().int().nonnegative().optional(),
});

/**
 * Save playback progress (command for mutations)
 *
 * Automatically calculates completion status using VIDEO_PROGRESS.COMPLETION_THRESHOLD.
 *
 * Usage:
 * ```svelte
 * <script>
 *   import { savePlaybackProgress } from '$lib/remote/library.remote';
 *
 *   function handleTimeUpdate(event) {
 *     const { currentTime, duration } = event.target;
 *     // Debounce this in practice
 *     savePlaybackProgress({
 *       contentId,
 *       positionSeconds: currentTime,
 *       durationSeconds: duration
 *     });
 *   }
 * </script>
 * ```
 */
export const savePlaybackProgress = command(
  saveProgressSchema,
  async (data) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);

    const completed =
      data.durationSeconds > 0 &&
      data.positionSeconds / data.durationSeconds >=
        VIDEO_PROGRESS.COMPLETION_THRESHOLD;

    return api.access.saveProgress(data.contentId, {
      positionSeconds: data.positionSeconds,
      durationSeconds: data.durationSeconds,
      completed,
      restarts: data.restarts,
    });
  }
);

/**
 * Start a piece again: the person's place goes to 0 on every device, and it
 * leaves Continue. A finished piece stays finished. `restarts` is how often it
 * has been started again now, 0 for one never begun. A page calls the store's
 * `startAgain` (`$lib/collections`), which has the Undo.
 */
export const restartPlayback = command(
  z.object({ contentId: z.string().uuid() }),
  async ({
    contentId,
  }): Promise<{ ok: true; restarts: number } | { ok: false; why: WhyNot }> => {
    const { platform, cookies, locals } = getRequestEvent();
    if (!locals.user) return { ok: false, why: 'signedOut' };
    try {
      const { restarts } = await createServerApi(
        platform,
        cookies
      ).access.restartPlayback(contentId);
      return { ok: true, restarts };
    } catch (err) {
      const why = whyNot(err);
      if (why === 'failed') {
        logReadFailure('A piece was not started again', { contentId }, err);
      }
      return { ok: false, why };
    }
  }
);

/**
 * Remove a piece from the person's Continue on every device, until they next
 * play it (Codex-4mxee.3.3). The browser's `removeFromContinue` (progress
 * store) calls it after writing both stores, so the rail is already updated.
 */
export const dismissFromContinue = command(
  z.string().uuid(),
  async (contentId) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);
    return api.access.dismissFromContinue(contentId);
  }
);

/**
 * Undo "Remove from Continue" (Codex-4mxee.10.6; prototype H's Undo): the
 * piece is back in the person's Continue on every device, in its own place.
 * The browser's undo (progress store) calls it after putting both stores back.
 */
export const restoreToContinue = command(
  z.string().uuid(),
  async (contentId) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);
    return api.access.restoreToContinue(contentId);
  }
);

/**
 * Undo "Mark as finished" (Codex-4mxee.10.6): the person's row back as the
 * card showed it, so the piece returns to its place at its position. The
 * worker's `unfinishPlaybackSchema` is the authority; this is its shape.
 */
const unfinishSchema = z.object({
  contentId: z.string().uuid(),
  positionSeconds: z.number().int().nonnegative(),
  durationSeconds: z.number().int().positive(),
  updatedAt: z.string().datetime(),
});

export const unfinishPlayback = command(
  unfinishSchema,
  async ({ contentId, ...was }) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);
    return api.access.unfinishPlayback(contentId, was);
  }
);

/**
 * "Clear your history" at an org, on every device (Codex-4mxee.7.2). The
 * browser's `clearHistory` (library store) calls it after stamping its rows,
 * so both Histories have already dropped what was finished before it.
 */
export const clearOrgHistory = command(
  clearOrgHistorySchema,
  async ({ organizationId }) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);
    return api.account.clearOrgHistory(organizationId);
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// Batched Progress Query (for library list)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Batched progress fetch for library items
 *
 * When rendering a library list with progress indicators,
 * use this to avoid n+1 queries.
 */
export const getPlaybackProgressBatch = query.batch(
  z.string().uuid(),
  async (_contentIds) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);

    // Fetch library which includes progress for each item
    const library = await api.access.getUserLibrary();

    // Create lookup map for progress data
    const progressMap = new Map<
      string,
      { positionSeconds: number; durationSeconds: number; completed: boolean }
    >();

    if (library?.items) {
      for (const item of library.items) {
        if (item.progress) {
          progressMap.set(item.content.id, {
            positionSeconds: item.progress.positionSeconds ?? 0,
            durationSeconds: item.progress.durationSeconds ?? 0,
            completed: item.progress.completed ?? false,
          });
        }
      }
    }

    // Return resolver function
    return (contentId: string) =>
      progressMap.get(contentId) ?? {
        positionSeconds: 0,
        durationSeconds: 0,
        completed: false,
      };
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// Continue Watching Query (server-backed resume rail)
// ─────────────────────────────────────────────────────────────────────────────

const continueWatchingQuerySchema = z
  .object({
    limit: z.number().int().positive().max(50).optional(),
    /** On an org's site: only that org's pieces (owner, 2026-12-09). */
    organizationId: workerFilters.organizationId,
  })
  .optional();

/**
 * The read's pool: the worker's largest page. The worker orders rows by when
 * each piece was acquired, not last played, so a smaller pool could miss a
 * piece played recently but acquired long ago. The read runs server to
 * server; only the selector's capped rail reaches the browser.
 */
const CONTINUE_POOL = '100';

/**
 * Get the authenticated user's cross-device "continue watching" items.
 *
 * Server-backed via the access library API + persisted `video_playback`
 * progress — NOT localStorage — so a resume list started on one device shows
 * up on another. Powers WP-11's compact SSR "Continue watching" rail on the
 * platform landing page.
 *
 * Self-scoped: the underlying library query derives the user from the
 * forwarded session cookie; there is no client-supplied userId. Anonymous
 * visitors get an empty list (no throw) — mirrors {@link getUserLibrary}. On
 * any transport/API error the rail degrades to empty rather than crashing the
 * streamed load (see apps/web CLAUDE.md "Shell + Stream").
 *
 * The selection rule (filter in-progress → sort by recency → cap → map) lives
 * in the pure {@link selectContinueWatching}, which is unit-tested without a
 * DB. URL building is deferred to the caller: each item carries
 * `slug` / `id` / `organizationSlug`, and WP-11 finishes the link with
 * `buildContentUrl(page.url, item)` at render time (cross-org routing needs
 * the request host).
 */
export const getContinueWatching = query(
  continueWatchingQuerySchema,
  async (params): Promise<ContinueWatchingItem[]> => {
    const { platform, cookies, locals } = getRequestEvent();

    // Anonymous visitors have no server-backed progress. Return an empty rail
    // instead of 401-ing the streamed landing load.
    if (!locals.user) return [];

    try {
      const api = createServerApi(platform, cookies);

      // The worker keeps only pieces under way (its `in_progress` filter is
      // `isInProgress`), scoped to the org on an org's site. The pure selector
      // does the authoritative recency sort + cap: the backend has no
      // last-played sort, so its default ('recent') is used.
      const searchParams = new URLSearchParams({
        filter: 'in_progress',
        limit: CONTINUE_POOL,
      });
      if (params?.organizationId) {
        searchParams.set('organizationId', params.organizationId);
      }
      const library = await api.access.getUserLibrary(searchParams);

      return selectContinueWatching(library?.items ?? [], {
        limit: params?.limit ?? CONTINUE_WATCHING_LIMIT,
      });
    } catch (error) {
      logger.error('Failed to load continue-watching items', {
        organizationId: params?.organizationId ?? null,
        error: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  }
);
