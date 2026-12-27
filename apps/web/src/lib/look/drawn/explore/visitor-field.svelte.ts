/**
 * The words a visitor types on Explore. The list answers at once; the address
 * follows a moment later, in the place of the one before, so a list can be
 * sent and Back is never a letter at a time.
 *
 * One or two letters sift the list and never reach the address, nor take off
 * the words that are in it (`visitorAddress` says why).
 *
 * Call it while the page is made.
 */
import {
  gateSearchQuery,
  isSearchQueryBelowFloor,
} from '@codex/validation/pure';
import { onDestroy } from 'svelte';
import { afterNavigate, goto } from '$app/navigation';
import { page } from '$app/state';

const REST_MS = 350;

/**
 * @param inAddress - The words the address holds.
 * @param addressWith - This page's address, with these words in it.
 */
export function visitorField(
  inAddress: () => string,
  addressWith: (words: string) => string
) {
  let typed = $state<string | null>(null);
  let busy = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function keep() {
    clearTimeout(timer);
    busy = false;
    if (typed === null || isSearchQueryBelowFloor(typed)) return;
    const to = addressWith(typed);
    if (to === `${page.url.pathname}${page.url.search}`) return;
    void goto(to, { replaceState: true, noScroll: true, keepFocus: true });
  }

  // They have gone somewhere else, or taken the words off: the address stands.
  afterNavigate(() => {
    if (busy || typed === null) return;
    if ((gateSearchQuery(typed) ?? '') !== inAddress()) typed = null;
  });
  onDestroy(() => clearTimeout(timer));

  return {
    get words(): string {
      return typed ?? inAddress();
    },
    /** A list that moves at every letter is only in the way. */
    get busy(): boolean {
      return busy;
    },
    type(words: string) {
      typed = words;
      busy = true;
      clearTimeout(timer);
      timer = setTimeout(keep, REST_MS);
    },
    keep,
  };
}
