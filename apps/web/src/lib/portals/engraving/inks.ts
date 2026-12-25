/**
 * The inks a cover is drawn in: red on paper, and lit red on dark.
 *
 * Their name is kept with every pair (`courses.cover_engraving`), so changing
 * a colour here means a new name, and the studio then offers to draw the
 * covers that still wear the old one.
 */
import type { CoverEngravingGround } from '@codex/validation/pure';
import type { EngravingInks } from './engrave';

export const INKS_NAME = 'ink1';

/** `most` is how far a line ever goes from `line` towards `deep`, 0 to 1. */
export interface Ink extends EngravingInks {
  readonly most: number;
}

export const INKS: Readonly<Record<CoverEngravingGround, Ink>> = {
  paper: {
    bare: [244, 232, 210],
    line: [168, 13, 20],
    deep: [58, 8, 12],
    most: 0.88,
  },
  dark: {
    bare: [26, 3, 4],
    line: [214, 74, 52],
    deep: [255, 214, 160],
    most: 0.8,
  },
};

/** Whether a cover's drawings are there, and in today's inks. */
export function isDrawn(
  coverEngraving: { readonly inks: string } | null | undefined
): boolean {
  return coverEngraving?.inks === INKS_NAME;
}
