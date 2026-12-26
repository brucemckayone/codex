/**
 * The drawn Search, with its stylesheet in before it is drawn: asked for by
 * `SearchScreenHost` where it would have asked for today's (`searchMotion` in
 * `../inside`), so nothing of it is in the frame's own scripts.
 */
import { sheetIsHere } from '../../sheet-is-here';
import { SHEET } from './sheet';

export async function drawnSearch() {
  const [read, href] = await Promise.all([
    import('./Search.svelte'),
    sheetIsHere(SHEET.href),
  ]);
  SHEET.href = href;
  return read.default;
}
