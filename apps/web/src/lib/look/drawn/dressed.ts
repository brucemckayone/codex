/**
 * The parts behind one of the frame's doors (`./inside`, `./visit`), and the
 * stylesheets they stand in.
 *
 * The parts are kept for the visit. The sheets are asked for again at every
 * move: the org layout links them only where it draws the look, so they are
 * gone from the page after the studio, or a page a visitor still has from
 * today, and an answer kept from before would say that they are here. Coming
 * back, the page would be drawn bare until they are.
 *
 * With nothing new it is the very object it was, and nothing is waited for
 * (`routes/_org/[slug]/+layout.ts` says why that matters).
 */
import { sheetIsHere } from '../sheet-is-here';

export function dressed<Parts extends object>(
  parts: Parts,
  sheets: readonly string[]
): () => Promise<Parts & { sheets: string[] }> {
  let kept: (Parts & { sheets: string[] }) | null = null;
  return async () => {
    // By the address each came by last. One that was dropped on its way has
    // another than it began with, and the page has it by that.
    const here = await Promise.all((kept?.sheets ?? sheets).map(sheetIsHere));
    if (!kept || here.some((address, i) => address !== kept?.sheets[i])) {
      kept = { ...parts, sheets: here };
    }
    return kept;
  };
}
