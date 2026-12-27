/**
 * All that somebody inside needs of the look round a page, behind one door
 * (`../frame`): five would put the names of each one's files on every page of
 * every space.
 */
import { dressed } from './dressed';
import End from './frame/End.svelte';
import Start from './frame/Start.svelte';
import { groundOf, landOf } from './lands';
import Lost from './parts/Lost.svelte';
import { Player } from './player/small';
import { searchMotion } from './search/way';
import { FONTS, SHEETS } from './sheets';

export const inside = dressed(
  {
    fonts: FONTS,
    landOf,
    groundOf,
    /** What stands before the page (the panel, the top bar) and after it (the dock, the foot). */
    Start,
    End,
    /** A page that failed. It is here already: with the line down nothing can be fetched. */
    Lost,
    /** The small player, and Up next. */
    Player,
    searchMotion,
  },
  SHEETS
);
