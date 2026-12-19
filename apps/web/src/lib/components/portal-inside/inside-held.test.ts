// @vitest-environment node
/**
 * The held inside is drawn where the inside draws itself (Codex-4mxee.10.18
 * step 3), so when the inside is drawn under it nothing moves: every element
 * it draws sits at the same class path as in the real inside (PortalInside,
 * through InsideSide and InsideHome), with the same elements before it
 * (`held-structure.ts`). Its rules are the inside's frame partial, which the
 * inside imports first (step 7), so the held page's background read carries
 * only those, and no rule for what it draws is left in `inside.css`. The
 * planted cases below show it fails on a drift.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'svelte/server';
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

const HELD = read('InsideHeld.svelte');
const { default: InsideHeld } = await import('./InsideHeld.svelte');
const REAL: RealPage = {
  source: read('PortalInside.svelte'),
  parts: {
    InsideSide: read('InsideSide.svelte'),
    InsideHome: read('InsideHome.svelte'),
  },
  // the world: absolutely placed behind everything, drawn once read
  behind: new Set(['InsideWorld']),
};

describe('InsideHeld', () => {
  it('draws each thing where the inside draws it', () => {
    expect(drift(HELD, REAL)).toEqual([]);
  });

  it('draws the frame, the name and how far: in the top bar, the side and the home’s head', () => {
    const paths = placesOf(HELD).map((p) => p.path);
    for (const end of [
      'span.ins-where__name',
      'b.ins-home__title',
      'span.ins-home__prog',
      'h1.ins-title',
      'a.ins-back',
    ]) {
      expect(
        paths.some((p) => p.endsWith(end)),
        end
      ).toBe(true);
    }
  });

  it('is laid out by the inside’s frame, on the pressed card’s world or its dark ground', () => {
    expect(HELD).toMatch(/import '\.\/inside-frame\.css';/);
    expect(HELD).not.toMatch(/import '\.\/inside\.css';/);
    expect(HELD).toMatch(/<section class="ins" data-theme="dark"/);
    // The ground's own colours, the card's (step 5); none held, none set: dark.
    const held = {
      page: 'inside',
      href: '/journeys/bone-deep/dashboard',
      title: 'Bone Deep',
      done: 2,
      total: 3,
      home: false,
      at: 0,
    } as const;
    const ground = {
      bg: 'rgb(29, 31, 23)',
      g1: 'rgb(2, 91, 69)',
      g2: 'rgb(129, 60, 31)',
    };
    expect(
      render(InsideHeld, { props: { held: { ...held, ground } } }).body
    ).toContain(
      '<div class="ins-in" data-org-brand="" style="--pp-bg: rgb(29, 31, 23); --pp-g1: rgb(2, 91, 69); --pp-g2: rgb(129, 60, 31);">'
    );
    expect(render(InsideHeld, { props: { held } }).body).toContain(
      '<div class="ins-in" data-org-brand="">'
    );
  });

  it('is styled by the frame alone: the inside imports it first, and keeps no rule for what it draws', () => {
    expect(REAL.source).toMatch(
      /import '\.\/inside-frame\.css';\n\s*import '\.\/inside\.css';/
    );
    expect(rulesStyling(read('inside.css'), classesOf(HELD))).toEqual([]);
    expect(rulesStyling(read('inside-frame.css'), classesOf(HELD))).not.toEqual(
      []
    );
  });

  it('fails on a rule for what it draws left in `inside.css` (planted)', () => {
    const own = read('inside.css');
    expect(
      rulesStyling(
        `${own}\n.ins[data-side-open] :is(.x, .ins-top) { opacity: 0; }`,
        classesOf(HELD)
      )
    ).toEqual(['.ins[data-side-open] :is(.x, .ins-top)']);
  });

  it('fails on a drift (planted): a class renamed, or an element before it left out', () => {
    expect(
      drift(HELD.replace('ins-home__title', 'ins-home__name'), REAL)
    ).not.toEqual([]);
    const noHead = HELD.replace(
      /<div class="ins-side__head">[\s\S]*?<\/div>\n/,
      ''
    );
    expect(noHead).not.toBe(HELD);
    expect(drift(noHead, REAL)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('a.ins-home: drawn after []'),
      ])
    );
  });
});
