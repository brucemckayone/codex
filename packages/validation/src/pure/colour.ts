/**
 * WCAG's contrast maths, for whatever paints words on a colour somebody chose:
 * the brand editor and the emails.
 */

/**
 * A #RGB or #RRGGBB hex string as 0–255 channels, or null. Strict, as CSS is:
 * a colour with one bad digit is not a colour.
 */
export function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return null;
  return [
    Number.parseInt(expanded.slice(0, 2), 16),
    Number.parseInt(expanded.slice(2, 4), 16),
    Number.parseInt(expanded.slice(4, 6), 16),
  ];
}

/** Linearise a single 0–1 sRGB channel (undo gamma). */
function linearise(channel: number): number {
  return channel <= 0.03928
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance (0 = black … 1 = white), or null for a bad hex. */
export function relativeLuminance(hex: string): number | null {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb;
  return (
    0.2126 * linearise(r / 255) +
    0.7152 * linearise(g / 255) +
    0.0722 * linearise(b / 255)
  );
}

/** WCAG contrast ratio in 1…21, or null if either hex is unparseable. */
export function contrastRatio(a: string, b: string): number | null {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  if (la === null || lb === null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
