/**
 * The Front's uploads by address (Codex-4mxee.12.1, 12.3): the poster is
 * named by the colours it was drawn in, so a brand change never shows a
 * stale one; the picture's widths are the ones it was stored at.
 */
import { describe, expect, it } from 'vitest';
import {
  brandPosterColours,
  pictureOf,
  posterColours,
  posterOf,
  posterToBake,
} from './front-poster';

const brand = {
  primary: '#E11D48',
  secondary: '#1F2937',
  accent: '#F59E0B',
  background: null,
  overrides: {},
};
const ORG = '11111111-1111-4111-8111-111111111111';

describe('posterColours', () => {
  it('is 16 hex digits, the same for the same colours, whatever their case', () => {
    const a = posterColours(brand);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(posterColours({ ...brand, primary: '#e11d48' })).toBe(a);
  });

  it('changes with any brand colour', () => {
    const a = posterColours(brand);
    expect(posterColours({ ...brand, accent: '#10B981' })).not.toBe(a);
    expect(posterColours({ ...brand, background: '#F6EFE6' })).not.toBe(a);
  });

  it("reads the shader's own colours only when the brand uses them", () => {
    const a = posterColours(brand);
    const stored = { 'shader-color-primary': '#0EA5E9' };
    expect(posterColours({ ...brand, overrides: stored })).toBe(a);
    const own = posterColours({
      ...brand,
      overrides: { ...stored, 'shader-use-custom-colors': '1' },
    });
    expect(own).not.toBe(a);
    expect(
      posterColours({
        ...brand,
        overrides: {
          'shader-color-primary': '#22C55E',
          'shader-use-custom-colors': '1',
        },
      })
    ).not.toBe(own);
  });
});

describe('posterOf', () => {
  const colours = posterColours(brand);

  it('names the three files under the colours it was baked in', () => {
    expect(
      posterOf({ poster: { colours } }, ORG, colours, 'https://cdn.test')
    ).toEqual({
      wide: `https://cdn.test/front/${ORG}/posters/${colours}/wide.webp`,
      tall: `https://cdn.test/front/${ORG}/posters/${colours}/tall.webp`,
      share: `https://cdn.test/front/${ORG}/posters/${colours}/share.jpg`,
    });
  });

  it('is null when none is baked, one is baked for other colours, or there is no host', () => {
    expect(posterOf({}, ORG, colours, 'https://cdn.test')).toBeNull();
    expect(
      posterOf(
        { poster: { colours: '0123456789abcdef' } },
        ORG,
        colours,
        'https://cdn.test'
      )
    ).toBeNull();
    expect(posterOf({ poster: { colours } }, ORG, colours, null)).toBeNull();
  });
});

describe('pictureOf', () => {
  const key = `front/${ORG}/pictures/22222222-2222-4222-8222-222222222222`;

  it('lists each stored width once, never wider than the picture', () => {
    const pic = pictureOf(
      { picture: { key, w: 600, h: 400 } },
      'https://cdn.test'
    );
    expect(pic).toEqual({
      src: `https://cdn.test/${key}/lg.webp`,
      srcset: [
        `https://cdn.test/${key}/sm.webp 200w`,
        `https://cdn.test/${key}/md.webp 400w`,
        `https://cdn.test/${key}/lg.webp 600w`,
      ].join(', '),
      w: 600,
      h: 400,
      share: `https://cdn.test/${key}/share.jpg`,
    });
  });

  it('is null with no picture or no host', () => {
    expect(pictureOf({}, 'https://cdn.test')).toBeNull();
    expect(
      pictureOf({ picture: { key, w: 600, h: 400 } }, undefined)
    ).toBeNull();
  });
});

// The page (public info) and the studio (its settings) both name the poster
// from the brand as it is stored, so they can never disagree (Codex-4mxee.12.3).
describe('brandPosterColours', () => {
  it('is posterColours over the stored overrides JSON', () => {
    const overrides = {
      'shader-use-custom-colors': '1',
      'shader-color-primary': '#0EA5E9',
    };
    expect(
      brandPosterColours({
        ...brand,
        tokenOverrides: JSON.stringify(overrides),
      })
    ).toBe(posterColours({ ...brand, overrides }));
    expect(brandPosterColours({ ...brand, tokenOverrides: null })).toBe(
      posterColours(brand)
    );
  });
});

describe('posterToBake', () => {
  const settings = (poster: string | null) => ({
    primaryColorHex: brand.primary,
    secondaryColorHex: brand.secondary,
    accentColorHex: brand.accent,
    backgroundColorHex: brand.background,
    tokenOverrides: null,
    front: poster ? JSON.stringify({ poster: { colours: poster } }) : null,
  });
  const now = posterColours(brand);

  it('names the colours to bake when none is baked, or one for older colours', () => {
    expect(posterToBake(settings(null))).toBe(now);
    expect(posterToBake(settings('0000000000000000'))).toBe(now);
  });

  it('is null when the saved poster is for the saved colours', () => {
    expect(posterToBake(settings(now))).toBeNull();
  });
});
