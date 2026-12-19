// @vitest-environment node
/**
 * For you held over the place it leaves (Codex-4mxee.10.18 steps 4 and 5):
 * the place's own content is hidden under it, and a place that covers the
 * window (`.org-main--cover`: a portal's inside or sales page, a piece,
 * lifted over the frame) is let down to its own layer while it is held, so
 * For you lies over it (before, the lifted place's ground hid it: For you
 * held from a portal's inside was a bare page until it landed). The cascade
 * is the browser's; this holds the rules to their places.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const HELD = readFileSync(
  join(import.meta.dirname, 'ForYouHeld.svelte'),
  'utf8'
);
const LAYOUT = readFileSync(
  join(import.meta.dirname, '../../../routes/_org/[slug]/+layout.svelte'),
  'utf8'
);

/** A rule's body in a stylesheet, by its exact selector. */
const rule = (css: string, selector: string) =>
  css.match(
    new RegExp(
      `${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`
    )
  )?.[1] ?? null;

describe('ForYouHeld over the place it leaves', () => {
  it('hides the place’s own content under it', () => {
    expect(
      rule(HELD, ':global(#main-content[data-held-over]) > :global(*)')
    ).toMatch(/visibility: hidden/);
  });

  it('lets a covering place down to the place’s own layer while it is held, so it lies over it', () => {
    // a place is its own layer; a covering one is lifted over the frame
    expect(rule(LAYOUT, '.org-main')).toMatch(/z-index: 1;/);
    expect(rule(LAYOUT, '.org-main--cover')).toMatch(
      /z-index: calc\(var\(--z-fixed\) \+ 5\)/
    );
    // held over, it is let down again: For you (z-index 1, after it) lies over it
    expect(rule(HELD, ':global(#main-content[data-held-over])')).toMatch(
      /z-index: 1;/
    );
    expect(rule(HELD, '.fy-held')).toMatch(/z-index: 1;/);
  });
});
