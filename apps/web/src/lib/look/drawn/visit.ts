/**
 * All that a public page needs of the look round it, for somebody who has not
 * joined, behind one door (`../frame`), as `./inside` is for those who have:
 * its bar, its Menu and its foot, and one stylesheet with none of the panel's
 * or the dock's.
 */
import { sheetIsHere } from '../sheet-is-here';
import { FONTS } from './fonts';
import { groundOf } from './lands';
import Lost from './parts/Lost.svelte';
import { Player } from './player/small';
import { visitorSearchMotion } from './search/way';
import sheet from './styles/visit.css?url';
import End from './visit/End.svelte';
import Start from './visit/Start.svelte';

export async function visit() {
  return {
    fonts: FONTS,
    sheets: [await sheetIsHere(sheet)],
    groundOf,
    Start,
    End,
    Lost,
    Player,
    searchMotion: visitorSearchMotion,
  };
}
