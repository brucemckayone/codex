// @vitest-environment node
/**
 * The held sales page is drawn where the sales page draws itself
 * (Codex-4mxee.10.18 step 3): its ground and Back, in the page's own classes
 * and stylesheet, each at the same class path as in the real page, with the
 * same elements before it (`held-structure.ts`); and nothing else, so no
 * word of the page can be drawn somewhere it then moves from. Its rules are
 * the page's frame partial, which the page imports first (step 7), so the
 * held page's background read carries only those, and no rule for what it
 * draws is left in the page's own stylesheet. The planted cases below show
 * it fails on a drift.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  classesOf,
  drift,
  placesOf,
  type RealPage,
  rulesStyling,
} from '../piece/__fixtures__/held-structure';

const read = (file: string) =>
  readFileSync(join(import.meta.dirname, file), 'utf8');

const HELD = read('SalesHeld.svelte');
const REAL_SOURCE = read('PortalSalesPage.svelte');
const REAL: RealPage = {
  source: REAL_SOURCE,
  // the world: absolutely placed behind everything
  behind: new Set(['SalesWorld']),
};

/** The section's attributes that are written as plain text (the page's look), as `name=value`. */
const fixedAttributes = (source: string) =>
  [
    ...(source
      .match(/<section\b[^>]*>/)?.[0]
      .matchAll(/\s(data-[a-z-]+)="([^"{]+)"/g) ?? []),
  ].map(([, n, v]) => `${n}=${v}`);

describe('SalesHeld', () => {
  it('draws each thing where the sales page draws it', () => {
    expect(drift(HELD, REAL)).toEqual([]);
  });

  it('draws the ground and Back, and no words', () => {
    const paths = placesOf(HELD).map((p) => p.path);
    expect(paths).toEqual([
      'section.spp',
      'section.spp > div.pp-in',
      'section.spp > div.pp-in > div.pp-glow',
      'section.spp > div.pp-in > header.pp-top',
      'section.spp > div.pp-in > header.pp-top > div.pp-top__row',
      'section.spp > div.pp-in > header.pp-top > div.pp-top__row > a.pp-icon',
    ]);
  });

  it('has the page’s look: the same fixed attributes, its frame’s stylesheet, its dark ground', () => {
    expect(fixedAttributes(HELD)).toEqual(fixedAttributes(REAL_SOURCE));
    expect(fixedAttributes(HELD)).toContain('data-theme=dark');
    expect(HELD).toMatch(/import '\.\/portal-page-frame\.css';/);
    expect(HELD).not.toMatch(/import '\.\/portal-page\.css';/);
    expect(HELD).toMatch(/<div class="pp-in" data-org-brand>/);
    // its glow at the first chapter's depth (chapters.test.ts: always the film's)
    expect(HELD).toMatch(/const arc = arcAt\(\[\], 0\);/);
  });

  it('is styled by the frame alone: the page imports it first, and keeps no rule for what it draws', () => {
    expect(REAL_SOURCE).toMatch(
      /import '\.\/portal-page-frame\.css';\n\s*import '\.\/portal-page\.css';/
    );
    expect(rulesStyling(read('portal-page.css'), classesOf(HELD))).toEqual([]);
    expect(
      rulesStyling(read('portal-page-frame.css'), classesOf(HELD))
    ).not.toEqual([]);
  });

  it('fails on a rule for what it draws left in the page’s own (planted)', () => {
    const own = read('portal-page.css');
    const classes = classesOf(HELD);
    expect(
      rulesStyling(`${own}\n.spp .pp-icon:hover { color: red; }`, classes)
    ).toEqual(['.spp .pp-icon:hover']);
    expect(
      rulesStyling(
        `${own}\n@media (width > 1px) { .x, .spp :is(.y, .pp-top__row) { gap: 0; } }`,
        classes
      )
    ).toEqual(['.spp :is(.y, .pp-top__row)']);
  });

  it('fails on a drift (planted): a class renamed, a look attribute lost', () => {
    expect(drift(HELD.replace('pp-top__row', 'pp-top__bar'), REAL)).not.toEqual(
      []
    );
    expect(
      fixedAttributes(HELD.replace(' data-form="glance"', ''))
    ).not.toEqual(fixedAttributes(REAL_SOURCE));
  });
});
