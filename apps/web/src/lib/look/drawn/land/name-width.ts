/**
 * How wide the space's name is, as a share of the size it is set in: with it
 * the styles make the name as wide as the page. The server cannot measure
 * letters, so it reckons; the page measures them once its typeface is in.
 */

/** Capitals and small letters of the look's one typeface, near enough. */
const CAPITAL = 0.9467;
const SMALL = 0.58;

export const widthOf = (name: string): string =>
  [...name]
    .reduce(
      (wide, letter) =>
        wide +
        (letter === letter.toLowerCase() && letter !== letter.toUpperCase()
          ? SMALL
          : letter === ' '
            ? 0.3
            : CAPITAL),
      0
    )
    .toFixed(2);

/** The name's own width, measured. A long one is set in lines and keeps its size. */
export async function fitName(root: HTMLElement): Promise<void> {
  const name = root.querySelector<HTMLElement>('.fp-name:not([data-long])');
  const pen = document.createElement('canvas').getContext('2d');
  if (!name || !pen) return;
  const { fontWeight, fontFamily } = getComputedStyle(name);
  const words = name.textContent ?? '';
  const font = `${fontWeight} 100px ${fontFamily}`;
  // Not in: it is measured in what it is shown in.
  await document.fonts.load(font, words).catch(() => []);
  if (!name.isConnected) return;
  pen.font = font;
  pen.letterSpacing = '-2px';
  const wide = (pen.measureText(words).width / 100) * 1.004;
  if (wide > 0) root.style.setProperty('--fp-fit', wide.toFixed(3));
}
