/**
 * Joining a space, from a page of it: it follows the space, and what the page
 * reads of them is asked again, so what followers have opens where they are.
 */
import { invalidate } from '$app/navigation';
import { followingStore } from '$lib/client/following.svelte';
import { describeThrown } from '$lib/client-log';
import { logger } from '$lib/observability';
import { followOrganization } from '$lib/remote/org.remote';

/** @returns False when it did not get through, and then nothing has changed. */
export async function joinSpace(orgId: string): Promise<boolean> {
  // Said at once wherever the page shows it.
  followingStore.set(orgId, true);
  try {
    await followOrganization(orgId);
  } catch (thrown) {
    logger.warn('space.join_failed', describeThrown(thrown));
    followingStore.set(orgId, false);
    return false;
  }
  await invalidate('app:auth');
  return true;
}
