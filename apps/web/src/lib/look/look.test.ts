import { DEFAULT_LOOK, LOOK_KEY, LOOKS } from '@codex/validation/pure';
import { describe, expect, it } from 'vitest';
import { tokenOverrideStyle } from '$lib/brand-editor/css-injection';
import { lookIn, lookOf, mayChooseLook } from './look';

const MARROW = 'of-blood-and-bones';
const saved = (tokenOverrides: string | null, slug = MARROW) => ({
  slug,
  brandFineTune: { tokenOverrides },
});

describe('which look an org wears', () => {
  it('is today until one is chosen', () => {
    expect(DEFAULT_LOOK).toBe('today');
    expect(lookOf(null)).toBe('today');
    expect(lookOf({ slug: MARROW })).toBe('today');
    expect(lookOf(saved(null))).toBe('today');
    expect(lookOf(saved('{"card-style":"soft"}'))).toBe('today');
  });

  it('reads every look on the list', () => {
    for (const look of LOOKS) {
      expect(lookOf(saved(JSON.stringify({ [LOOK_KEY]: look })))).toBe(look);
    }
  });

  it('never trusts what is stored: unknown, malformed and odd values are today', () => {
    for (const value of ['Drawn', 'toString', '', 1, null, ['drawn'], {}]) {
      expect(lookIn(MARROW, { [LOOK_KEY]: value })).toBe('today');
    }
    for (const raw of ['not json', '[]', '"drawn"', 'null', '{"org-look":']) {
      expect(lookOf(saved(raw))).toBe('today');
    }
  });
});

describe('who may choose', () => {
  it('is MARROW alone: a saved look counts for nothing anywhere else', () => {
    const drawn = JSON.stringify({ [LOOK_KEY]: 'drawn' });
    expect(lookOf(saved(drawn))).toBe('drawn');
    for (const slug of ['studio-alpha', 'marrow', '', 'constructor']) {
      expect(mayChooseLook(slug)).toBe(false);
      expect(lookOf(saved(drawn, slug))).toBe('today');
    }
    expect(mayChooseLook(null)).toBe(false);
    expect(lookOf({ brandFineTune: { tokenOverrides: drawn } })).toBe('today');
  });
});

describe('the look and the CSS', () => {
  it('never becomes a custom property', () => {
    const style = tokenOverrideStyle(
      { [LOOK_KEY]: 'drawn', 'heading-color': '#a80d14' },
      { [LOOK_KEY]: 'drawn' }
    );
    // The neighbour is written, so the look is left out by name and not
    // because nothing was.
    expect(style).toContain('#a80d14');
    expect(style).not.toContain(LOOK_KEY);
    expect(style).not.toContain('drawn');
  });
});
