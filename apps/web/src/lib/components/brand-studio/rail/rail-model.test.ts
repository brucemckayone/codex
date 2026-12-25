/**
 * Rail navigation-model tests (Codex-cijzb · WP-1.5).
 *
 * Exercises the pure spine: group structure, search matching + jump, the
 * "Affects:" surface map, and the change-ledger diff. No DOM.
 */
import { describe, expect, test } from 'vitest';
import type { BrandEditorState } from '$lib/brand-editor';
import { CARD_STYLE_REGISTRY } from '$lib/card-styles/registry';
import {
  controlMatchesQuery,
  diffBrandState,
  FIELD_LABELS,
  findControlGroup,
  firstControlMatch,
  flattenControls,
  isFieldDirty,
  RAIL_GROUPS,
  type RailControlId,
  type RailControlMeta,
  railGroups,
} from './rail-model';

/** Resolve a control by id or throw — keeps tests free of non-null assertions. */
function control(id: RailControlId): RailControlMeta {
  const found = flattenControls().find((c) => c.id === id);
  if (!found) throw new Error(`missing rail control: ${id}`);
  return found;
}

function makeState(
  overrides: Partial<BrandEditorState> = {}
): BrandEditorState {
  return {
    primaryColor: '#3B82F6',
    secondaryColor: null,
    accentColor: null,
    backgroundColor: null,
    fontBody: null,
    fontHeading: null,
    radius: 0.5,
    density: 1,
    logoUrl: null,
    tokenOverrides: {},
    darkOverrides: null,
    darkTokenOverrides: null,
    ...overrides,
  };
}

describe('RAIL_GROUPS structure', () => {
  test('has exactly the four groups in order', () => {
    expect(RAIL_GROUPS.map((g) => g.id)).toEqual([
      'foundations',
      'identity',
      'hero',
      'page',
    ]);
  });

  test('every control carries a label, keywords, and non-empty affects', () => {
    for (const control of flattenControls()) {
      expect(control.label.length).toBeGreaterThan(0);
      expect(control.keywords.length).toBeGreaterThan(0);
      expect(control.affects.length).toBeGreaterThan(0);
    }
  });

  test('maps controls to the expected groups', () => {
    expect(findControlGroup('colours')).toBe('foundations');
    expect(findControlGroup('shape')).toBe('foundations');
    expect(findControlGroup('typography')).toBe('identity');
    expect(findControlGroup('logo')).toBe('identity');
    // WP-1.6: hero-text (org name + subheading) folded into Identity.
    expect(findControlGroup('hero-text')).toBe('identity');
    expect(findControlGroup('hero-effects')).toBe('hero');
    expect(findControlGroup('hero-film')).toBe('hero');
    // Codex-7104r: the one card style for every card on the site.
    expect(findControlGroup('cards')).toBe('page');
  });
});

describe('the look, offered only where a space may choose one', () => {
  const ids = (may: boolean) =>
    flattenControls(railGroups(may)).map((c) => c.id);

  test('adds one control to Page and changes nothing else', () => {
    expect(railGroups(false)).toBe(RAIL_GROUPS);
    expect(ids(false)).not.toContain('look');
    expect(ids(true).filter((id) => id !== 'look')).toEqual(ids(false));
    const page = railGroups(true).find((g) => g.id === 'page');
    expect(page?.controls[0]?.id).toBe('look');
  });

  test('is what a search for "look" opens, and only there', () => {
    expect(firstControlMatch('look', railGroups(true))?.control.id).toBe(
      'look'
    );
    expect(firstControlMatch('look')?.control.id).toBe('front');
  });
});

describe('Affects map is honest', () => {
  test('brand colours reach buttons, links and hero', () => {
    const colours = flattenControls().find((c) => c.id === 'colours');
    expect(colours?.affects).toEqual(
      expect.arrayContaining(['Buttons', 'Links', 'Hero'])
    );
  });

  test('typography reaches titles + cards (WP-0.1 heading reach)', () => {
    const typography = flattenControls().find((c) => c.id === 'typography');
    expect(typography?.affects).toEqual(
      expect.arrayContaining(['Titles', 'Cards', 'Headings'])
    );
  });
});

describe('controlMatchesQuery', () => {
  const accent = control('colours');
  const shader = control('hero-effects');

  test('empty query matches everything', () => {
    expect(controlMatchesQuery(accent, '')).toBe(true);
    expect(controlMatchesQuery(accent, '   ')).toBe(true);
  });

  test('matches on a keyword, case-insensitively', () => {
    expect(controlMatchesQuery(accent, 'ACCENT')).toBe(true);
    expect(controlMatchesQuery(shader, 'shader')).toBe(true);
  });

  test('matches on an affects surface', () => {
    expect(controlMatchesQuery(accent, 'links')).toBe(true);
  });

  test('non-matching query is rejected', () => {
    expect(controlMatchesQuery(shader, 'radius')).toBe(false);
  });
});

describe('hero-text control (WP-1.6)', () => {
  test('lives in Identity and is searchable by hero/name/subheading terms', () => {
    const heroText = control('hero-text');
    expect(findControlGroup('hero-text')).toBe('identity');
    // Discoverable whether the admin searches "hero", org identity, or the
    // subheading — it sits in Identity but the hero group's mental model must
    // still surface it.
    expect(controlMatchesQuery(heroText, 'hero')).toBe(true);
    expect(controlMatchesQuery(heroText, 'name')).toBe(true);
    expect(controlMatchesQuery(heroText, 'subheading')).toBe(true);
    expect(controlMatchesQuery(heroText, 'tagline')).toBe(true);
    expect(controlMatchesQuery(heroText, 'zzzznope')).toBe(false);
  });
});

describe('firstControlMatch (search jump target)', () => {
  test('returns the first matching control + its group', () => {
    const match = firstControlMatch('font');
    expect(match?.control.id).toBe('typography');
    expect(match?.groupId).toBe('identity');
  });

  test('null for an empty query', () => {
    expect(firstControlMatch('')).toBeNull();
  });

  test('null when nothing matches', () => {
    expect(firstControlMatch('xyzzy-nope')).toBeNull();
  });

  test('finds the intro film by the words a creator uses for it', () => {
    for (const word of ['film', 'intro', 'video', 'trailer']) {
      expect(firstControlMatch(word)?.control.id).toBe('hero-film');
    }
  });

  test('finds the card style by the words a creator uses for it', () => {
    for (const word of ['card style', 'thumbnails', 'tiles', 'frost']) {
      expect(firstControlMatch(word)?.control.id).toBe('cards');
    }
  });
});

describe('diffBrandState + isFieldDirty (change ledger)', () => {
  test('no changes when saved === pending', () => {
    const saved = makeState();
    const pending = makeState();
    expect(diffBrandState(saved, pending)).toEqual([]);
  });

  test('lists only the changed fields with their labels', () => {
    const saved = makeState();
    const pending = makeState({ primaryColor: '#FF0000', radius: 1 });
    const changes = diffBrandState(saved, pending);
    expect(changes.map((c) => c.field).sort()).toEqual([
      'primaryColor',
      'radius',
    ]);
    expect(changes.find((c) => c.field === 'primaryColor')?.label).toBe(
      FIELD_LABELS.primaryColor
    );
  });

  test('detects deep changes inside object-valued fields', () => {
    const saved = makeState({ tokenOverrides: {} });
    const pending = makeState({ tokenOverrides: { 'shader-preset': 'flow' } });
    const changes = diffBrandState(saved, pending);
    expect(changes.map((c) => c.field)).toContain('tokenOverrides');
  });

  describe('the choices kept in the override map', () => {
    const labels = (
      saved: Record<string, string | null>,
      pending: Record<string, string | null>
    ) =>
      diffBrandState(
        makeState({ tokenOverrides: saved }),
        makeState({ tokenOverrides: pending })
      ).map((c) => c.label);

    test('are each named, with what they were changed to', () => {
      expect(labels({}, { 'org-look': 'drawn' })).toEqual([
        'How your pages look: Drawn',
      ]);
      expect(labels({ 'org-look': 'drawn' }, {})).toEqual([
        'How your pages look: Today’s pages',
      ]);
      expect(labels({}, { 'card-style': 'frost' })).toEqual([
        `Card style: ${CARD_STYLE_REGISTRY.frost.name}`,
      ]);
      expect(labels({}, { 'org-focus': 'watch' })).toEqual([
        'What you mainly make: Mostly videos',
      ]);
      expect(labels({}, { 'front-lead': 'portal' })).toEqual([
        'Your selling page opens with: The main portal',
      ]);
    });

    test('stand beside the fine-tunes, which keep one line between them', () => {
      expect(
        labels(
          { 'heading-color': '#111111' },
          {
            'heading-color': '#222222',
            'shader-preset': 'flow',
            'org-look': 'drawn',
            'card-dial-frost-blur': '12',
          }
        )
      ).toEqual([
        'How your pages look: Drawn',
        'Card style adjustments',
        FIELD_LABELS.tokenOverrides,
      ]);
    });

    test('say nothing when only the order of the map changed', () => {
      expect(labels({ a: '1', b: '2' }, { b: '2', a: '1' })).toEqual([]);
    });
  });

  test('isFieldDirty targets a single field', () => {
    const saved = makeState();
    const pending = makeState({ fontHeading: 'Inter' });
    expect(isFieldDirty(saved, pending, 'fontHeading')).toBe(true);
    expect(isFieldDirty(saved, pending, 'primaryColor')).toBe(false);
  });

  test('null saved/pending yields no changes', () => {
    expect(diffBrandState(null, makeState())).toEqual([]);
    expect(isFieldDirty(null, makeState(), 'radius')).toBe(false);
  });
});
