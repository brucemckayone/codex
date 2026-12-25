/**
 * What is typed in a page's own field. The list answers at once; the address
 * follows a moment later and takes the place of the one before, so a list can
 * be kept and sent, and Back is never a letter at a time.
 *
 * Call it while the page is made. `page.url` decides unless somebody is
 * typing: a link that takes the words off, or Back, is what stands.
 */
import { onDestroy } from 'svelte';
import { afterNavigate, goto } from '$app/navigation';
import { page } from '$app/state';

const REST_MS = 350;

/** An address with these words in it, and everything else it had. */
export function withWords(
  url: Pick<URL, 'pathname' | 'searchParams'>,
  words: string
): string {
  const params = new URLSearchParams(url.searchParams);
  if (words.trim()) params.set('q', words.trim());
  else params.delete('q');
  const query = params.toString();
  return `${url.pathname}${query ? `?${query}` : ''}`;
}

export function createTyped() {
  let typed = $state<string | null>(null);
  let busy = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const inAddress = () => page.url.searchParams.get('q') ?? '';

  function keep() {
    clearTimeout(timer);
    busy = false;
    if (typed === null) return;
    const to = withWords(page.url, typed);
    if (to === `${page.url.pathname}${page.url.search}`) return;
    void goto(to, { replaceState: true, noScroll: true, keepFocus: true });
  }

  // Somebody has gone somewhere else, or taken the words off: the address
  // stands. While they still type, and where it only caught up with them, the
  // field is left alone (the space they have just typed is not in it).
  afterNavigate(() => {
    if (!busy && typed?.trim() !== inAddress()) typed = null;
  });
  onDestroy(() => clearTimeout(timer));

  return {
    get words(): string {
      return typed ?? inAddress();
    },
    /** Somebody is typing now: a list that moves at every letter is only in the way. */
    get busy(): boolean {
      return busy;
    },
    type(words: string) {
      typed = words;
      busy = true;
      clearTimeout(timer);
      timer = setTimeout(keep, REST_MS);
    },
    /** Now, and not in a moment: Enter, or the field was left. */
    keep,
    /** This page's address with other choices, and the words as they stand. */
    href: (address: string): string =>
      withWords(new URL(address, page.url), typed ?? inAddress()),
  };
}
