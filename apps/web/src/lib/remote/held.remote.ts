/**
 * Which pieces are open to the person signed in, for a page of cards outside
 * any space (`$lib/for-you/held.svelte`). A space's cards never ask: the sets
 * its frame brings say it.
 */
import { canViewEachBodySchema } from '@codex/validation';
import { command, getRequestEvent } from '$app/server';
import { createServerApi } from '$lib/server/api';
import { logReadFailure } from '$lib/server/read-failure';

/**
 * An answer for each piece, in the order asked; null where it could not be
 * read, or nobody is signed in: that is never a "no". A `command`, so that a
 * page opened again after a purchase is not told what it was told before it.
 */
export const readMayOpenNow = command(
  canViewEachBodySchema.shape.contentIds,
  async (contentIds): Promise<(boolean | null)[]> => {
    const { platform, cookies, locals } = getRequestEvent();
    if (!locals.user) return contentIds.map(() => null);
    try {
      const api = createServerApi(platform, cookies);
      const open = new Set(await api.access.canViewEach(contentIds));
      return contentIds.map((id) => open.has(id));
    } catch (error) {
      logReadFailure(
        'Which pieces are theirs was not read',
        { pieces: contentIds.length },
        error
      );
      return contentIds.map(() => null);
    }
  }
);
