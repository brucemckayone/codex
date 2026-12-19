// @vitest-environment node
/**
 * The held inside is drawn where the inside draws itself (Codex-4mxee.10.18
 * step 3), so when the inside is drawn under it nothing moves: every element
 * it draws sits at the same class path as in the real inside (PortalInside,
 * through InsideSide and InsideHome), with the same elements before it
 * (`held-structure.ts`). The planted cases below show it fails on a drift.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  drift,
  placesOf,
  type RealPage,
} from '../piece/__fixtures__/held-structure';

const read = (file: string) =>
  readFileSync(join(import.meta.dirname, file), 'utf8');

const HELD = read('InsideHeld.svelte');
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

  it('is laid out by the inside’s own stylesheet, on its dark ground', () => {
    expect(HELD).toMatch(/import '\.\/inside\.css';/);
    expect(HELD).toMatch(/<section class="ins" data-theme="dark"/);
    expect(HELD).toMatch(/<div class="ins-in" data-org-brand>/);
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
