/**
 * All that somebody inside needs of the look round a page, behind one door
 * (`../frame`): five would put the names of each one's files on every page of
 * every space.
 */
import type { SearchMotion } from '$lib/components/search/search-motion';
import { sheetIsHere } from '../sheet-is-here';
import End from './frame/End.svelte';
import { ripple } from './frame/ripple';
import Start from './frame/Start.svelte';
import { groundOf, landOf } from './lands';
import Lost from './parts/Lost.svelte';
import { onSought } from './search/at';
import { FONTS, SHEETS } from './sheets';

/** How Search comes out of its button, the screen it is, and that it opens at an address of its own. */
const searchMotion: SearchMotion = {
  ...ripple,
  screen: () => import('./search/screen').then((read) => read.drawnSearch()),
  onSought,
};

export async function inside() {
  return {
    fonts: FONTS,
    sheets: await Promise.all(SHEETS.map(sheetIsHere)),
    landOf,
    groundOf,
    /** What stands before the page (the panel, the top bar) and after it (the dock, the foot). */
    Start,
    End,
    /** A page that failed. It is here already: with the line down nothing can be fetched. */
    Lost,
    searchMotion,
  };
}
