/**
 * What they hold is read as they land, and the browser keeps it. Back from
 * paying they can land before our record of it, and then every page they go to
 * next would still ask them for what they have just bought. So when it becomes
 * theirs WHILE THEY ARE HERE, it is read again: once, and never otherwise.
 *
 * Call it as the component is made: it holds an effect.
 */
import { orgCopy } from '$lib/org-copy/org-copy.svelte';

export function readHeldAgain(
  org: () => { id: string; slug: string },
  theirs: () => boolean
): void {
  let landedBefore = !theirs();
  $effect(() => {
    if (!landedBefore || !theirs()) return;
    landedBefore = false;
    const { id, slug } = org();
    void orgCopy.refresh({ id, slug }, ['standing']);
  });
}
