/**
 * The share drawer, with its stylesheet in before it is drawn: asked for as
 * its button is pressed and not before, so no page has more of it than that.
 */
import { sheetIsHere } from '../../sheet-is-here';
import { SHEET } from './sheet';

async function dressed() {
  SHEET.href = await sheetIsHere(SHEET.href);
}

export async function shareDrawer() {
  const [read] = await Promise.all([import('./Share.svelte'), dressed()]);
  return read.default;
}
