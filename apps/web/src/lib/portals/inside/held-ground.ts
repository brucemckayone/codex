/**
 * The inside's ground at the press (Codex-4mxee.10.18 step 5, idea 4): the
 * colours the held inside is drawn on (`InsideHeld`: those of the card it
 * was opened from, from the same palette the inside paints from), read off
 * the held page the inside lands under, so it starts on them and the hold
 * lets go with nothing changing. None on the server, nor with no inside
 * held, nor from a held inside on the dark ground.
 *
 * It reads the page, not the hold (`pieceHold`): the hold's module is in
 * the script every place shares, and an inside reading it would split it
 * into a file of its own there.
 */
const GROUND = ['--pp-bg', '--pp-g1', '--pp-g2'] as const;

export function groundUnderHold(
  doc: Document | undefined
): Record<string, string> {
  // On the server there is no page, and no HTMLElement to ask about.
  if (!doc) return {};
  const held = doc.querySelector('section.ins[inert] > .ins-in');
  if (!(held instanceof HTMLElement)) return {};
  const out: Record<string, string> = {};
  for (const name of GROUND) {
    const value = held.style.getPropertyValue(name).trim();
    if (!value) return {};
    out[name] = value;
  }
  return out;
}
