// @vitest-environment node
/**
 * The index style's CTA holds AA on its own paper in the dark theme
 * (round B3, Codex-4mxee.2.1).
 *
 * The CTA is `--color-link`, which org-brand.css nudges to 4.59:1 against
 * the org's BINDING ground: in dark, the lightest surface painted from it,
 * the card among them (brand-editor/ground.ts). The index card's paper is
 * that card mixed 12% away from its ink and then lifted a little where it
 * is very dark. Uncapped, the lift took the paper past the card itself, so
 * past the ground the link was nudged against: B3 read the CTA at 4.48:1.
 *
 * The paper is read from index.css and painted as the engines paint it
 * (OKLab mix, OKLCH to sRGB, clipped); the link is the stylesheet's nudge
 * through its TypeScript twin, `nudgeForGround`.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import {
  groundLuminance,
  ORG_SURFACE_STEPS,
  oklchStep,
  PLATFORM_GROUND_LUMINANCE,
} from '$lib/brand-editor/ground';
import { LINK_FLOOR, nudgeForGround } from '$lib/brand-editor/ground-nudge';
import {
  contrastRatio,
  relativeLuminance,
  TEXT_ON_BRAND_LUMINANCE_PIVOT,
} from '$lib/brand-editor/ink';
import {
  hexToOklch,
  oklchToSrgb,
  srgbToHex,
} from '$lib/brand-editor/oklch-math';

const here = dirname(fileURLToPath(import.meta.url));
const INDEX = readFileSync(
  join(here, '../styles/card-styles/index.css'),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//g, '');

/** The paper's recipe: the share mixed away from the ink, and its lift. */
function paperRecipe() {
  const decl = INDEX.match(/--_paper:\s*([^;]+);/)?.[1] ?? '';
  const share = decl.match(/var\(--_away\) ([\d.]+)%\)/);
  const lift = decl.match(
    /calc\(l \+ (?:min\(([\d.]+), l \* ([\d.]+) \/ ([\d.]+)\)|([\d.]+)) \* clamp\(0, \(([\d.]+) - l\) \* 1000, 1\)\)/
  );
  if (!share || !lift)
    throw new Error(`index.css --_paper is not the modelled recipe: ${decl}`);
  const [, capped, num, den, flat, below] = lift;
  return {
    share: Number(share[1]) / 100,
    /** The lift for a paper of lightness `l` (before the lift). */
    lift: (l: number) =>
      l < Number(below)
        ? capped
          ? Math.min(Number(capped), (l * Number(num)) / Number(den))
          : Number(flat)
        : 0,
  };
}

/** The paper under a LIGHT ink (dark theme): the card mixed toward black. */
function darkPaper(card: string): string {
  const { share, lift } = paperRecipe();
  const o = hexToOklch(card);
  if (!o) throw new Error(card);
  // Mixing toward black in OKLab scales L, a and b alike: hue is kept.
  const l = o.l * (1 - share);
  const { r, g, b } = oklchToSrgb(l + lift(l), o.c * (1 - share), o.h);
  return srgbToHex(r, g, b);
}

const LEVELS = [0x00, 0x18, 0x30, 0x48, 0x60];
const hex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
/** Dark grounds an org may paint: every one on the light-ink side. */
const GROUNDS = LEVELS.flatMap((r) =>
  LEVELS.flatMap((g) => LEVELS.map((b) => hex(r, g, b)))
).filter((g) => (relativeLuminance(g) ?? 1) < TEXT_ON_BRAND_LUMINANCE_PIVOT);
const BRANDS = [
  '#A62B0C',
  '#C24129',
  '#2563EB',
  '#0F766E',
  '#7C3AED',
  '#E11D48',
  '#737373',
  '#F59E0B',
];
const [CARD_DL, CARD_K] = ORG_SURFACE_STEPS.dark['--color-surface-card'];

describe('the index CTA on its paper, dark theme', () => {
  test('holds 4.5:1 for every brand on every dark org ground', () => {
    const fails: string[] = [];
    for (const ground of GROUNDS) {
      const card = oklchStep(ground, CARD_DL, CARD_K);
      const gy = Number(groundLuminance(ground, 'dark'));
      if (!card || !Number.isFinite(gy)) continue;
      const paper = darkPaper(card);
      for (const brand of BRANDS) {
        const link = nudgeForGround(brand, gy, LINK_FLOOR)?.hex ?? brand;
        const ratio = contrastRatio(link, paper) ?? 0;
        if (ratio < 4.5)
          fails.push(
            `${brand} on ${ground} (paper ${paper}): ${ratio.toFixed(2)}`
          );
      }
    }
    expect(fails, fails.slice(0, 8).join('\n')).toEqual([]);
  });

  test('holds on the platform’s own dark card, which binds at its #525252 panel', () => {
    const paper = darkPaper('#404040');
    for (const brand of BRANDS) {
      const link =
        nudgeForGround(brand, PLATFORM_GROUND_LUMINANCE.dark, LINK_FLOOR)
          ?.hex ?? brand;
      expect(contrastRatio(link, paper), brand).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('the lift never takes the paper past the card’s own lightness', () => {
    // OKLCH lightness, within 8-bit rounding: the paper also carries 12%
    // less chroma, which on a blue moves its luminance by ~1e-4 either way.
    for (const ground of GROUNDS) {
      const card = oklchStep(ground, CARD_DL, CARD_K);
      if (!card) continue;
      expect(hexToOklch(darkPaper(card))?.l ?? 1, ground).toBeLessThanOrEqual(
        (hexToOklch(card)?.l ?? 0) + 0.003
      );
    }
  });
});
