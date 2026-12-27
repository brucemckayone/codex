/**
 * The drawn Search, with its stylesheet in before it is drawn: asked for by
 * `SearchScreenHost` where it would have asked for today's (`searchMotion` in
 * `../inside`), so nothing of it is in the frame's own scripts.
 */
import { sheetIsHere } from '../../sheet-is-here';
import { SHEET } from './sheet';

async function dressed() {
  SHEET.href = await sheetIsHere(SHEET.href);
}

export async function drawnSearch() {
  const [read] = await Promise.all([import('./Search.svelte'), dressed()]);
  return read.default;
}

export async function visitorSearch() {
  const [read] = await Promise.all([
    import('./VisitorSearch.svelte'),
    dressed(),
  ]);
  return read.default;
}
