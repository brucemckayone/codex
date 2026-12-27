/**
 * The person's own version, moved after a write of theirs: another tab or
 * device that holds their library, their standing or their activity here
 * reads it again when it next checks.
 */
import {
  type InvalidateUserLibraryArgs,
  invalidateUserLibrary,
} from '@codex/cache';
import { isServiceError } from '@codex/service-errors';

/** The signed-in person's library bump, from a route's context. */
export function libraryBumpOf(ctx: {
  env: { CACHE_KV?: InvalidateUserLibraryArgs['kv'] };
  executionCtx: { waitUntil(promise: Promise<unknown>): void };
  user: { id: string };
  obs?: InvalidateUserLibraryArgs['logger'];
}): InvalidateUserLibraryArgs {
  return {
    kv: ctx.env.CACHE_KV,
    waitUntil: ctx.executionCtx.waitUntil.bind(ctx.executionCtx),
    userId: ctx.user.id,
    logger: ctx.obs,
  };
}

/**
 * A write of the person's own, then their library version bump, so another
 * device's library store refetches. A write that throws may still have
 * landed, so the bump runs then too (review S7); a refusal (a 4xx: the
 * service checked and wrote nothing) bumps nothing. `changed` says whether an
 * answered write moved anything.
 */
export async function writeThenBumpLibrary<T>(
  bump: InvalidateUserLibraryArgs,
  write: () => Promise<T>,
  changed: (result: T) => boolean = () => true
): Promise<T> {
  let moved = true;
  try {
    const result = await write();
    moved = changed(result);
    return result;
  } catch (error) {
    if (isServiceError(error) && error.statusCode < 500) moved = false;
    throw error;
  } finally {
    if (moved) invalidateUserLibrary(bump);
  }
}
