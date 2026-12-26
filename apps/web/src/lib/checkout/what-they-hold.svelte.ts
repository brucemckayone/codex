/**
 * What somebody holds is read as they land, and the browser keeps it for its
 * next pages. Back from paying they can land BEFORE our record of it, and then
 * every page they go to next would ask them for what they have just bought. So
 * when it becomes theirs while they are here it is read again: once, and never
 * where they landed after it.
 *
 * The three arrivals beside this file ask for it, each in the one way its page
 * has of learning that it is theirs. So no page asks for it and none can
 * forget it. The space is the page's own; where there is none (the creators'
 * address) nothing is kept, and nothing is asked.
 */
import { page } from '$app/state';

async function readAgain(): Promise<void> {
  const org = page.data?.org as { id?: string; slug?: string } | undefined;
  if (!org?.id || !org.slug) return;
  const { id, slug } = org;
  // Read only when it is wanted: a page after paying is not made to wait for it.
  const { orgCopy } = await import('$lib/org-copy/org-copy.svelte');
  await orgCopy.refresh({ id, slug }, ['standing']);
}

/** Its file did not come: what is kept stays, and the frame asks later as it always does. */
const quietly = () => void readAgain().catch(() => {});

/**
 * For a page that says so itself: `theirs` turns true on it. Call it as the
 * component is made: it holds an effect.
 */
export function readAgainOnceTheirs(theirs: () => boolean): void {
  let landedBefore = !theirs();
  $effect(() => {
    if (!landedBefore || !theirs()) return;
    landedBefore = false;
    quietly();
  });
}

/**
 * For a page that never says so: its load sends them on the moment it is
 * theirs, and only then. The address is the new one before the old page goes,
 * so as it goes it knows where to. Call it as the component is made.
 *
 * @param way - Where they are sent once it is theirs; null while nothing is waited for.
 */
export function readAgainOnceSentTo(way: () => string | null): void {
  $effect(() => {
    const to = way();
    if (!to) return;
    return () => {
      if (location.pathname === to) quietly();
    };
  });
}
