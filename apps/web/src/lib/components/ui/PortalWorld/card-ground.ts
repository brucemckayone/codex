/**
 * What a portal card stands on, by its card style (Codex-4mxee.10.3;
 * prototype H round B2, the owner 2026-12-02: "by style"). PURE.
 *
 *  - world: a still of its world, live under a resting pointer: the styles
 *    whose cover fills the card and whose words stand on a dark body or a
 *    glass;
 *  - tint: the world's colour laid over the style's own fill, no canvas:
 *    the soft styles;
 *  - none: the paper styles, and the app's own Today card.
 *
 * Frost and floating-sheet are glass that is LIGHT in the light theme, with
 * dark words the lift was not made for: there they take the tint (the
 * owner's choice); in the dark theme their glass is dark and carries the
 * world. A row card never carries one: its cover melts sideways into its
 * sheet, and the world's fade is a cover's foot.
 */
export type CardGround = 'world' | 'tint' | 'none';

const WORLD_STYLES: ReadonlySet<string> = new Set([
  'smoke',
  'glass-sheet',
  'prism',
  'stained',
  'clear-glass',
]);
const TINT_STYLES: ReadonlySet<string> = new Set([
  'soft',
  'tonal',
  'bento',
  'hard-shadow',
]);
const LIGHT_GLASS: ReadonlySet<string> = new Set(['frost', 'floating-sheet']);

export function cardGround(
  style: string,
  theme: 'light' | 'dark',
  layout: string
): CardGround {
  if (layout === 'row') return 'none';
  if (TINT_STYLES.has(style)) return 'tint';
  if (LIGHT_GLASS.has(style)) return theme === 'dark' ? 'world' : 'tint';
  return WORLD_STYLES.has(style) ? 'world' : 'none';
}
