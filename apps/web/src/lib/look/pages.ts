/**
 * The pages a look draws, read only when a page of an org with that look is
 * opened: each is a dynamic import made in the page's own load, so an org
 * without it downloads none of it, and the server still draws the page whole.
 *
 * To move a page over: draw it in `./drawn/pages`, with its stylesheet, and
 * in ITS OWN `+page.ts` return
 *   `drawn: await drawnPage(event, () => import('$lib/look/drawn/pages/<Name>.svelte'))`.
 * Its `+page.svelte` draws `data.drawn.Page` with the SAME data it hands
 * today's. The import is written in the route, never in a list here: Kit links
 * the styles of a load's dynamic imports for every org, one level deep, so a
 * list here would bring every page's to each of them.
 *
 * The frame round the page is `./frame`, for the org layout alone. A page never
 * imports it (`./shown` says why).
 *
 * A drawn component has NO `<style>`, for the same reason. The look's styles
 * are files in `./drawn/styles`: the shared ones as one (`look.css`), each
 * page's own beside its component (`sheet`), linked by the org layout.
 */
import type { Component } from 'svelte';
import { mayChooseLook } from './look';
import { LOOK_PREVIEW } from './preview';
import { sheetIsHere } from './sheet-is-here';
import { type Depends, type Org, shownLook } from './shown';

/** What a drawn page's file gives: the page, and the address of its stylesheet. */
interface DrawnModule<C> {
  default: C;
  /** `export { default as sheet } from '../styles/<name>.css?url'`. */
  sheet: string;
}

/** A page as the look draws it. */
export interface Drawn<C> {
  Page: C;
  /** Linked by the org layout, after the shared one. */
  sheet: string;
}

/**
 * The page as the org's look draws it, or null for today's. Its file is asked
 * for before the org is known, beside the frame's and not after it, but only
 * in a space that may have a look: nobody else waits here at all.
 *
 * And only where the org layout draws the look for this person too (`look`):
 * a page of the look with none of its styles round it is no page.
 */
export async function drawnPage<C extends Component<never>>(
  event: {
    depends: Depends;
    params: { slug: string };
    parent: () => Promise<{ org: Org; look?: unknown }>;
  },
  read: () => Promise<DrawnModule<C>>
): Promise<Drawn<C> | null> {
  if (!mayChooseLook(event.params.slug)) return null;
  event.depends(LOOK_PREVIEW);
  const reading = read();
  // Its failure is told below, once it is known that the page is wanted.
  reading.catch(() => {});
  const { org, look } = await event.parent();
  if (shownLook(org) !== 'drawn' || look === null) return null;
  const { default: Page, sheet } = await reading;
  return { Page, sheet: await sheetIsHere(sheet) };
}
