// @vitest-environment node
/**
 * ContentCard's style rules that jsdom cannot see (Codex-4mxee.2.1).
 *
 * jsdom applies no component `<style>`, so these read the stylesheet text:
 *
 * - The imageless cover (Codex-ixe2c) is the journey card's measured fix
 *   (Codex-tnwnu), not a pale mix into `--color-surface-card`: a
 *   lightness-pinned brand plate, its pinned glow, and the dropcap ink that
 *   reads on it. The scrim is left exactly as it was, and stays the journey
 *   card's: the plate is what was too pale, never the ramp.
 * - The title-in-cover tile's title shrinks with the tile (round C1, B3): a
 *   fixed `--text-3xl` split "Obsidian," mid-word on a 150px tile. The tile
 *   is its own inline-size container, as JourneyEntryCard already is.
 * - A brand's own card surface is followed by the filled card's words
 *   (Codex-kx0no): where the org sets `--color-surface-card` by hand, the
 *   filled card takes its inks from that surface.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const styleOf = (path: string) => {
  const source = readFileSync(join(here, path), 'utf8');
  const css = source.slice(
    source.indexOf('<style>'),
    source.indexOf('</style>')
  );
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
};
const CC = styleOf('ContentCard.svelte');
const JEC = styleOf('../../journeys/JourneyEntryCard.svelte');

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
/** The body of the one rule whose selector is exactly `selector`. */
function rule(css: string, selector: string): string {
  const bodies = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, sel]) => squash(sel) === selector)
    .map(([, , body]) => body);
  expect(bodies, `${selector}: one rule`).toHaveLength(1);
  return bodies[0];
}
/** A declaration's value in a rule body. */
function decl(body: string, prop: string): string {
  const found = body.match(new RegExp(`(?:^|;|\\s)${prop}:\\s*([^;]+);`));
  expect(found, prop).not.toBeNull();
  return squash((found as RegExpMatchArray)[1]);
}

describe('the imageless cover (Codex-ixe2c)', () => {
  test('is the journey card’s lightness-pinned plate, not a mix into the card surface', () => {
    const plate = decl(rule(CC, '.cc__cover--brand'), 'background');
    expect(plate).not.toContain('--color-surface-card');
    expect(plate).toBe(decl(rule(JEC, '.jec__cover-brand'), 'background'));
  });

  test('its glow is the journey card’s pinned glow', () => {
    expect(decl(rule(CC, '.cc__cover--brand::after'), 'background')).toBe(
      decl(rule(JEC, '.jec__cover-brand::after'), 'background')
    );
  });

  test('the ghosted dropcap carries the ink the journey tile measured on that plate', () => {
    expect(decl(rule(CC, '.cc__flair-dropcap'), 'color')).toBe(
      decl(rule(JEC, '.jec__dropcap'), 'color')
    );
  });

  test('the scrim is untouched, and still the journey card’s', () => {
    expect(decl(rule(CC, '.cc--title-in-cover .cc__body'), 'background')).toBe(
      decl(rule(JEC, '.jec__scrim'), 'background')
    );
  });
});

describe('the title-in-cover tile’s title (round C1, B3)', () => {
  test('the tile is its own inline-size container', () => {
    expect(decl(rule(CC, '.cc--title-in-cover'), 'container-type')).toBe(
      'inline-size'
    );
  });

  test('the title follows the tile’s width, between text-lg and text-3xl', () => {
    const size = decl(
      rule(
        CC,
        ".cc--title-in-cover[data-content-type]:not([data-variant='compact']):not([data-variant='resume']):not([data-variant='featured']) .cc__title"
      ),
      'font-size'
    );
    expect(size).toMatch(
      /^clamp\(var\(--text-lg\), [\d.]+cqi, var\(--text-3xl\)\)$/
    );
  });
});

describe('a brand’s own card surface (Codex-kx0no)', () => {
  test('the filled card takes its inks from that surface', () => {
    const selector = squash(
      [...CC.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .map(([, sel]) => sel)
        .find((sel) => sel.includes("[style*='--color-surface-card:']")) ?? ''
    );
    expect(selector).toContain(':global(.org-layout');
    const body = rule(CC, selector);
    expect(decl(body, '--color-text')).toMatch(
      /^oklch\(from var\(--color-surface-card\) /
    );
    for (const ink of [
      '--color-heading',
      '--color-text-primary',
      '--color-text-secondary',
      '--color-text-tertiary',
      '--color-text-muted',
    ])
      expect(decl(body, ink), ink).toMatch(
        /--color-surface-card|var\(--color-text\)/
      );
  });
});
