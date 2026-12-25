/**
 * BrandStudioRail behaviour tests (Codex-cijzb · WP-1.5 + rail-UX overhaul).
 *
 * Proves the rail's OWN navigation surface — the master/detail model: a BROWSE
 * list of grouped control rows + search, and a FOCUS view where a chosen control
 * owns the full height with a Back affordance and (for colours) the contextual
 * editing-theme + contrast bar. The REUSED brand-editor leaf components are
 * mocked to an inert stub (they have their own suites, and their real deps —
 * Melt, the logo remote form, OKLCH canvas — don't need to load to test the
 * rail's navigation logic).
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BrandEditorState } from '$lib/brand-editor';
import { brandEditor } from '$lib/brand-editor';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

// Paraglide messages — deterministic strings, no generated-module dependency.
// The rail's own strings are stubbed; every other message (the contrast
// pill's legibility list) is the real one.
vi.mock('$paraglide/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('$paraglide/messages')>()),
  branding_title: () => 'Branding',
  branding_description: () => 'Theme your whole space.',
  branding_save: () => 'Save changes',
}));

// Reused leaf/level components → inert stub (see StubField.test.svelte). Each
// factory inlines the import so it is safe under vi.mock hoisting (a shared
// const would be referenced before initialization).
vi.mock(
  '$lib/components/brand-editor/levels/BrandEditorColors.svelte',
  () => import('./rail/StubField.test.svelte')
);
vi.mock(
  '$lib/components/brand-editor/levels/BrandEditorFineTuneColors.svelte',
  () => import('./rail/StubField.test.svelte')
);
vi.mock(
  '$lib/components/brand-editor/levels/BrandEditorFineTuneTypography.svelte',
  () => import('./rail/StubField.test.svelte')
);
vi.mock(
  '$lib/components/brand-editor/levels/BrandEditorHeroEffects.svelte',
  () => import('./rail/StubField.test.svelte')
);
vi.mock(
  '$lib/components/brand-editor/levels/BrandEditorHeroText.svelte',
  () => import('./rail/StubField.test.svelte')
);
vi.mock(
  '$lib/components/brand-editor/levels/BrandEditorLogo.svelte',
  () => import('./rail/StubField.test.svelte')
);
vi.mock(
  '$lib/components/brand-editor/levels/BrandEditorShape.svelte',
  () => import('./rail/StubField.test.svelte')
);
vi.mock(
  '$lib/components/brand-editor/levels/BrandEditorTypography.svelte',
  () => import('./rail/StubField.test.svelte')
);
// The Cards control has its own test (BrandEditorCards.svelte.test.ts).
vi.mock(
  '$lib/components/brand-editor/levels/BrandEditorCards.svelte',
  () => import('./rail/StubField.test.svelte')
);

// "Your selling page" has its own test (BrandEditorFront.svelte.test.ts).
// "Your selling page" stores its picture at once: its stub calls the
// `onsaved` the rail hands it, so the reload wiring is proved here.
vi.mock(
  '$lib/components/brand-editor/levels/BrandEditorFront.svelte',
  () => import('./rail/OnSavedStub.test.svelte')
);

import BrandStudioRail from './BrandStudioRail.svelte';

const ORG_ID = '00000000-0000-4000-8000-000000000000';

function makeSaved(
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

function mountRail(onpreviewreload?: () => void) {
  return mount(BrandStudioRail, {
    target: document.body,
    props: { saving: false, isDirty: false, onsave: () => {}, onpreviewreload },
  });
}

function typeSearch(value: string) {
  const input = document.querySelector<HTMLInputElement>(
    '.brand-rail__search-input'
  );
  if (!input) throw new Error('search input not found');
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  return input;
}

/** Labels of the currently-visible browse control rows, in order. */
function visibleRowLabels(): string[] {
  return Array.from(document.querySelectorAll('.rail-row__label')).map(
    (el) => el.textContent?.trim() ?? ''
  );
}

/** Open a control's focus view by its row label. */
function openRow(label: string) {
  const row = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.rail-row')
  ).find(
    (r) => r.querySelector('.rail-row__label')?.textContent?.trim() === label
  );
  if (!row) throw new Error(`control row not found: ${label}`);
  row.click();
  flushSync();
}

describe('BrandStudioRail', () => {
  let component: ReturnType<typeof mount> | null = null;

  beforeEach(() => {
    brandEditor.close();
    brandEditor.open(ORG_ID, makeSaved());
  });

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    brandEditor.close();
    document.body.innerHTML = '';
  });

  test('browse renders the four groups', () => {
    component = mountRail();
    const groups = document.querySelectorAll('.brand-rail__group');
    expect(groups).toHaveLength(4);
    const labels = Array.from(
      document.querySelectorAll('.brand-rail__group-label')
    ).map((g) => g.textContent?.replace(/\s+/g, ' ').trim() ?? '');
    expect(labels.some((l) => l.includes('Foundations'))).toBe(true);
    expect(labels.some((l) => l.includes('Identity'))).toBe(true);
    expect(labels.some((l) => l.includes('Hero'))).toBe(true);
    expect(labels.some((l) => l.includes('Page'))).toBe(true);
  });

  test('browse lists all ten control rows in order', () => {
    component = mountRail();
    expect(visibleRowLabels()).toEqual([
      'Colours',
      'Shape & density',
      'Typography',
      'Logo',
      'Hero text',
      'Effects',
      // The intro film (Codex-376dl).
      'Film',
      // The hero's own colours, moved from Fine-tune (Codex-1yd58).
      'Hero colours',
      // The one card style for every card on the site (Codex-7104r).
      'Cards',
      // The page that sells the org (Codex-4mxee.12.3).
      'Your selling page',
    ]);
  });

  test('a space that may choose its look has a row for it, whose switch writes the draft', () => {
    const seen: (string | null)[] = [];
    component = mount(BrandStudioRail, {
      target: document.body,
      props: {
        saving: false,
        isDirty: false,
        onsave: () => {},
        orgSlug: 'of-blood-and-bones',
        onfocuschange: (id: string | null) => seen.push(id),
      },
    });
    flushSync();
    expect(visibleRowLabels()).toHaveLength(11);
    openRow('How your pages look');
    expect(seen.at(-1)).toBe('look');
    document
      .querySelector<HTMLInputElement>('input[type="radio"][value="drawn"]')
      ?.click();
    flushSync();
    expect(brandEditor.pending?.tokenOverrides['org-look']).toBe('drawn');

    // The last thing read before a save says what it is, and its Reset takes
    // back that alone.
    brandEditor.setThemeTokenOverride('heading-color', '#a80d14');
    flushSync();
    const lines = () =>
      [...document.querySelectorAll('.ledger__label')].map(
        (el) => el.textContent
      );
    expect(lines()).toEqual([
      'How your pages look: Drawn',
      'Fine-tune & hero overrides',
    ]);
    document
      .querySelector<HTMLButtonElement>(
        '[aria-label="Reset How your pages look: Drawn"]'
      )
      ?.click();
    flushSync();
    expect(lines()).toEqual(['Fine-tune & hero overrides']);
    expect(brandEditor.pending?.tokenOverrides).toEqual({
      'heading-color': '#a80d14',
    });
  });

  test('opening Your selling page tells the route, which turns the preview to it (12.3)', () => {
    const seen: (string | null)[] = [];
    component = mount(BrandStudioRail, {
      target: document.body,
      props: {
        saving: false,
        isDirty: false,
        onsave: () => {},
        onfocuschange: (id: string | null) => seen.push(id),
      },
    });
    flushSync();
    openRow('Your selling page');
    expect(seen.at(-1)).toBe('front');
    document.querySelector<HTMLButtonElement>('.brand-rail__back')?.click();
    flushSync();
    expect(seen.at(-1)).toBeNull();
  });

  test('a picture stored in "Your selling page" reloads the preview', () => {
    const reload = vi.fn();
    component = mountRail(reload);
    openRow('Your selling page');
    document
      .querySelector<HTMLButtonElement>('[data-testid="stub-saved"]')
      ?.click();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test("Hero colours opens in the Hero group's own focus (the owner's, 2026-11-23)", () => {
    component = mountRail();
    openRow('Hero colours');
    expect(document.querySelector('.brand-rail__focus-body')).toBeTruthy();
    expect(
      document.querySelector('.brand-rail__focus-h')?.textContent?.trim()
    ).toBe('Hero colours');
  });

  test('clicking a control row opens its full-height focus', () => {
    component = mountRail();
    openRow('Typography');

    expect(document.querySelector('.brand-rail__focus-body')).toBeTruthy();
    expect(
      document.querySelector('.brand-rail__focus-h')?.textContent?.trim()
    ).toBe('Typography');
    // The browse list is unmounted — only one view is present at a time.
    expect(document.querySelector('.brand-rail__browse')).toBeNull();
  });

  test('Back returns from a focus to the browse list', () => {
    component = mountRail();
    openRow('Logo');
    expect(document.querySelector('.brand-rail__focus-body')).toBeTruthy();

    document.querySelector<HTMLButtonElement>('.brand-rail__back')?.click();
    flushSync();

    expect(document.querySelector('.brand-rail__browse')).toBeTruthy();
    expect(document.querySelector('.brand-rail__focus-body')).toBeNull();
  });

  test('the colour focus shows its Affects line + the editing-theme/contrast context bar', () => {
    component = mountRail();
    openRow('Colours');

    const affects =
      document.querySelector('.brand-rail__affects')?.textContent ?? '';
    expect(affects).toContain('Buttons');
    expect(affects).toContain('Hero');

    // The editing-theme + contrast bar is CONTEXTUAL — colour focus only.
    expect(
      document.querySelector('.brand-rail__context .contrast')
    ).toBeTruthy();
  });

  test('a non-colour focus does NOT render the contrast context bar', () => {
    component = mountRail();
    openRow('Shape & density');
    expect(document.querySelector('.brand-rail__context')).toBeNull();
  });

  test('search filters the browse rows to matches', () => {
    component = mountRail();
    typeSearch('shader');
    // Only hero-effects ("Effects") carries the "shader" keyword.
    expect(visibleRowLabels()).toEqual(['Effects']);
  });

  test('a non-matching query shows the empty state', () => {
    component = mountRail();
    typeSearch('zzzznope');
    expect(document.querySelector('.brand-rail__no-results')).toBeTruthy();
    expect(visibleRowLabels()).toEqual([]);
  });

  test('search "hero text" narrows to the hero-text row, excluding the rest of the hero', () => {
    component = mountRail();
    typeSearch('hero text');
    const rows = visibleRowLabels();
    expect(rows).toContain('Hero text');
    expect(rows).not.toContain('Effects');
    expect(rows).not.toContain('Film');
  });

  test('Enter in search opens the first match’s focus', () => {
    component = mountRail();
    const input = typeSearch('logo');
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    flushSync();

    // "logo" resolves to the Logo control → its focus opens directly.
    expect(document.querySelector('.brand-rail__focus-body')).toBeTruthy();
    expect(
      document.querySelector('.brand-rail__focus-h')?.textContent?.trim()
    ).toBe('Logo');
  });
});
