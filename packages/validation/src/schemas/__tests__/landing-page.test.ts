/**
 * `landing-page.ts` — the page kit's v2 vocabulary. Its enum-array equality
 * against `apps/web/src/lib/page-builder/kit/model/ids.ts` is checked in
 * that file's `ids.parity.test.ts` (a `@codex/validation` package test
 * cannot import an apps/web `$lib` module the other direction). These tests
 * cover this package's OWN write-boundary behaviour: `sectionStyleSchema`
 * degrades an unknown value, exactly like the legacy `designAxis` idiom it
 * mirrors. `pageDesignSchema.style` is the one exception — it REJECTS an
 * unrecognised value instead (owner decision 2026-09-28, Codex-61zsk.29).
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PORTAL_PAGE,
  isPortalPageId,
  PORTAL_PAGE_IDS,
} from '../../pure/portal-page';
import {
  COLOUR_SCHEME_IDS,
  isPortalWorldId,
  PAGE_DIALS,
  PAGE_STYLE_IDS,
  PORTAL_WORLD_IDS,
  pageDesignSchema,
  pageDialsSchema,
  pageFacetsSchema,
  SECTION_LAYOUTS,
  SECTION_SPACING_IDS,
  SECTION_TYPE_IDS,
  sectionStyleSchema,
  TYPE_FACETS,
} from '../landing-page';

describe('SECTION_LAYOUTS / SECTION_TYPE_IDS', () => {
  it('derives the type ids from the layout record keys, in declaration order', () => {
    expect(SECTION_TYPE_IDS).toEqual(Object.keys(SECTION_LAYOUTS));
    // 14 from 01-contract §2, + story and gallery (03-expressive-contract §3),
    // + inside, "What's inside" (03 X63, Codex-61zsk.52), + the four simple
    // sections, picture, heading, break and button (03 X64, Codex-61zsk.53).
    expect(SECTION_TYPE_IDS).toHaveLength(21);
  });

  it("every type's layout list is non-empty", () => {
    for (const type of SECTION_TYPE_IDS) {
      expect(SECTION_LAYOUTS[type].length).toBeGreaterThan(0);
    }
  });
});

describe('sectionStyleSchema', () => {
  it('accepts every declared scheme and spacing value', () => {
    for (const scheme of COLOUR_SCHEME_IDS) {
      expect(sectionStyleSchema.parse({ scheme }).scheme).toBe(scheme);
    }
    for (const spacing of SECTION_SPACING_IDS) {
      expect(sectionStyleSchema.parse({ spacing }).spacing).toBe(spacing);
    }
  });

  it('accepts an empty bag', () => {
    expect(sectionStyleSchema.parse({})).toEqual({});
  });

  it('DEGRADES an unknown value to undefined rather than rejecting', () => {
    const parsed = sectionStyleSchema.parse({
      scheme: 'ultra-brand',
      spacing: 'huge',
    });
    expect(parsed.scheme).toBeUndefined();
    expect(parsed.spacing).toBeUndefined();
  });

  it('strips an unknown key instead of rejecting it', () => {
    expect(
      sectionStyleSchema.parse({ scheme: 'brand', bogus: 'x' } as never)
    ).toEqual({ scheme: 'brand' });
  });
});

describe('pageDesignSchema', () => {
  it('accepts every declared Style value', () => {
    for (const style of PAGE_STYLE_IDS) {
      expect(pageDesignSchema.parse({ style }).style).toBe(style);
    }
  });

  // Owner decision 2026-09-28 (Codex-61zsk.29): "Reject the save." Was:
  // 'degrades an unknown Style to undefined rather than rejecting' — kept in
  // sync with journeys.ts's `sectionDesignSchema.style`, its twin, which
  // rejects for the same reason (see that file's test for the rationale).
  it('REJECTS an unknown Style instead of degrading it', () => {
    const result = pageDesignSchema.safeParse({ style: 'not-a-style' });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find(
        (i) => i.path.join('.') === 'style'
      );
      expect(issue?.message).toBe(
        'Unknown page Style. Refresh and choose a Style again.'
      );
    }
  });

  it('accepts an empty bag', () => {
    expect(pageDesignSchema.parse({})).toEqual({});
  });
});

describe('pageDialsSchema (03 X61)', () => {
  it('accepts every step of every dial', () => {
    for (const [dial, steps] of Object.entries(PAGE_DIALS))
      for (const step of steps)
        expect(pageDialsSchema.parse({ [dial]: step })).toEqual({
          [dial]: step,
        });
  });

  it('declares exactly the dials PAGE_DIALS lists', () => {
    const all = Object.fromEntries(
      Object.entries(PAGE_DIALS).map(([dial, steps]) => [dial, steps[1]])
    );
    expect(pageDialsSchema.parse(all)).toEqual(all);
  });

  // A dial's unknown step is the dial's reset (the Style's own), never a
  // failed save: the same degrade as a section's scheme.
  it("degrades an unknown step to the Style's, strips an unknown dial, and drops a bag that is not one", () => {
    expect(
      pageDialsSchema.parse({
        colour: 'neon',
        corners: 'brand',
        texture: 'grain',
      })
    ).toEqual({ corners: 'brand' });
    for (const bag of ['muted', 7, null, ['vivid']])
      expect(pageDialsSchema.parse(bag)).toBeUndefined();
  });

  it('rides on the page design, beside its Style', () => {
    expect(
      pageDesignSchema.parse({ style: 'soft', dials: { spacing: 'spacious' } })
    ).toEqual({ style: 'soft', dials: { spacing: 'spacious' } });
    expect(pageDesignSchema.parse({ style: 'soft', dials: 'airy' })).toEqual({
      style: 'soft',
    });
  });
});

describe('pageFacetsSchema (03 X73)', () => {
  it('accepts every Type', () => {
    for (const type of TYPE_FACETS)
      expect(pageFacetsSchema.parse({ type })).toEqual({ type });
  });

  // An unknown Type is the Style's own, never a failed save, as a dial's
  // unknown step is. Which Style may take which Type is checked on read.
  it("degrades an unknown Type to the Style's, and drops a bag that is not one", () => {
    expect(pageFacetsSchema.parse({ type: 'path', surface: 'soft' })).toEqual(
      {}
    );
    for (const bag of ['poster', 7, null, ['bold']])
      expect(pageFacetsSchema.parse(bag)).toBeUndefined();
  });

  it('rides on the page design, beside its dials', () => {
    expect(
      pageDesignSchema.parse({ style: 'clean', facets: { type: 'poster' } })
    ).toEqual({ style: 'clean', facets: { type: 'poster' } });
  });
});

describe("a portal page's world (Codex-4mxee.10.1)", () => {
  it('the four worlds, in the picker order', () => {
    expect(PORTAL_WORLD_IDS).toEqual(['mist', 'depths', 'water', 'night']);
  });

  it.each(PORTAL_WORLD_IDS)('keeps %s', (world) => {
    expect(pageDesignSchema.parse({ style: 'bold', world })).toEqual({
      style: 'bold',
      world,
    });
  });

  it('absent stays absent (the page reads as Mist)', () => {
    expect(pageDesignSchema.parse({ style: 'bold' })).toEqual({
      style: 'bold',
    });
  });

  it('refuses an unknown world rather than storing it', () => {
    expect(pageDesignSchema.safeParse({ world: 'lava' }).success).toBe(false);
    expect(pageDesignSchema.safeParse({ world: 3 }).success).toBe(false);
  });

  it('isPortalWorldId knows exactly the four', () => {
    for (const world of PORTAL_WORLD_IDS)
      expect(isPortalWorldId(world)).toBe(true);
    for (const value of ['lava', '', null, undefined, 1, {}])
      expect(isPortalWorldId(value)).toBe(false);
  });
});

describe('which sales page a portal draws', () => {
  it('the eight pages, in the order the studio shows them', () => {
    expect(PORTAL_PAGE_IDS).toEqual([
      'gathering',
      'through',
      'light',
      'touch',
      'around',
      'between',
      'unfold',
      'letters',
    ]);
    expect(DEFAULT_PORTAL_PAGE).toBe('gathering');
  });

  it.each(PORTAL_PAGE_IDS)('keeps %s', (page) => {
    expect(pageDesignSchema.parse({ style: 'bold', page })).toEqual({
      style: 'bold',
      page,
    });
  });

  it('absent stays absent (the page reads as the default)', () => {
    expect(pageDesignSchema.parse({ style: 'bold' })).not.toHaveProperty(
      'page'
    );
  });

  it.each(['spiral', '', null, 3])('refuses %j', (page) => {
    expect(pageDesignSchema.safeParse({ page }).success).toBe(false);
  });

  it('isPortalPageId knows exactly the eight', () => {
    for (const page of PORTAL_PAGE_IDS) expect(isPortalPageId(page)).toBe(true);
    for (const value of ['spiral', '', null, undefined, 1, {}])
      expect(isPortalPageId(value)).toBe(false);
  });
});

describe("a portal page's lettered cover (Codex-4mxee.10.2)", () => {
  it('keeps whether the cover carries its own lettering', () => {
    expect(pageDesignSchema.parse({ style: 'bold', lettered: true })).toEqual({
      style: 'bold',
      lettered: true,
    });
    expect(pageDesignSchema.parse({ style: 'bold', lettered: false })).toEqual({
      style: 'bold',
      lettered: false,
    });
  });

  it('absent stays absent (the cover is not lettered)', () => {
    expect(pageDesignSchema.parse({ style: 'bold' })).toEqual({
      style: 'bold',
    });
  });

  it('refuses anything but a boolean rather than storing it', () => {
    for (const lettered of ['true', 1, null, {}])
      expect(pageDesignSchema.safeParse({ lettered }).success).toBe(false);
  });
});
