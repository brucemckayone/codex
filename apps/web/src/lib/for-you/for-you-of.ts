/**
 * For you from the org's sets (part 10.10, `$lib/org-copy/views/for-you`):
 * the page at the org's address draws it with this, and so does a press held
 * open into it (Codex-4mxee.10.18 step 4, `HeldPage`), so the two draw the
 * same rows from the same copy. Null until the copy holds the catalogue.
 */
import { browser } from '$app/environment';
import { followingStore } from '$lib/client/following.svelte';
import { type FrameSets, placeSets } from '$lib/org-copy/place-sets';
import { forYouPageOf } from '$lib/org-copy/views/for-you';

export type ForYouPage = NonNullable<ReturnType<typeof forYouPageOf>>;

export function forYouOf(
  org: { id: string; slug: string },
  frame: FrameSets,
  words: {
    /** The time its words are read at. */
    now: string;
    /** The picks memory the request (or the browser's cookie) carries. */
    picksMemory: string | null;
  }
): ForYouPage | null {
  return forYouPageOf(placeSets(org, frame), {
    now: words.now,
    picksMemory: words.picksMemory,
    following:
      browser && followingStore.has(org.id)
        ? followingStore.get(org.id)
        : undefined,
  });
}
