/**
 * The look outlives everything else the brand page can do. A preset once
 * replaced an org's colours by surprise (2026-12-22); the look changes every
 * member page at once, so each way of writing the draft is tried against it.
 */
import {
  DEFAULT_LOOK,
  LOOK_KEY,
  LOOKS,
  tokenOverrideEntryProblem,
} from '@codex/validation/pure';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { lookIn } from '$lib/look/look';
import { brandEditor } from './brand-editor-store.svelte';
import { lookKept, lookToSave, withLook } from './look-choice';
import { BRAND_PRESETS } from './presets';
import type { BrandEditorState } from './types';

const ORG_ID = '00000000-0000-4000-8000-000000000001';
const MARROW = 'of-blood-and-bones';
const DRAWN = { [LOOK_KEY]: 'drawn', 'heading-color': '#a80d14' };

const brand = (
  tokenOverrides: Record<string, string | null>
): BrandEditorState => ({
  primaryColor: '#a80d14',
  secondaryColor: null,
  accentColor: null,
  backgroundColor: null,
  fontBody: null,
  fontHeading: null,
  radius: 0.5,
  density: 1,
  logoUrl: null,
  tokenOverrides,
  darkOverrides: null,
  darkTokenOverrides: null,
});

const pending = () => brandEditor.getSavePayload()?.tokenOverrides ?? null;
const saves = (saved: Record<string, string | null>) =>
  lookToSave(MARROW, saved, pending());

describe('choosing a look', () => {
  it('writes the look and leaves the rest of the map alone', () => {
    const before = { 'heading-color': '#a80d14', 'card-style': 'frost' };
    expect(withLook(before, 'drawn')).toEqual({
      ...before,
      [LOOK_KEY]: 'drawn',
    });
    expect(before).not.toHaveProperty(LOOK_KEY);
  });

  it("deletes the key for today's, so switching back leaves nothing behind", () => {
    expect(withLook(DRAWN, DEFAULT_LOOK)).toEqual({
      'heading-color': '#a80d14',
    });
    expect(withLook({}, DEFAULT_LOOK)).toEqual({});
  });

  it('is an entry the save accepts, so the page never drops it on load', () => {
    for (const look of LOOKS) {
      expect(tokenOverrideEntryProblem(LOOK_KEY, look)).toBeNull();
    }
  });
});

describe('what a save says about the look', () => {
  it('names it only when it was changed here', () => {
    expect(lookToSave(MARROW, {}, DRAWN)).toBe('drawn');
    expect(lookToSave(MARROW, DRAWN, {})).toBe('today');
    expect(lookToSave(MARROW, DRAWN, DRAWN)).toBeUndefined();
    expect(lookToSave(MARROW, {}, {})).toBeUndefined();
    expect(lookToSave(MARROW, null, null)).toBeUndefined();
  });

  it('says nothing from a tab that opened before it was chosen', () => {
    // The other tab saved Drawn; this one still holds today's and edits a colour.
    const opened = { 'heading-color': '#a80d14' };
    expect(
      lookToSave(MARROW, opened, { ...opened, 'heading-color': '#111111' })
    ).toBeUndefined();
  });

  it('never asks for one where a space may not choose', () => {
    expect(lookToSave('studio-alpha', {}, DRAWN)).toBeUndefined();
    expect(lookToSave(null, {}, DRAWN)).toBeUndefined();
  });
});

describe('the look the server kept', () => {
  it('is read from the map in its answer', () => {
    expect(lookKept(MARROW, JSON.stringify(DRAWN))).toBe('drawn');
    expect(lookKept(MARROW, '{}')).toBe('today');
    expect(lookKept(MARROW, null)).toBe('today');
  });

  it('is nothing where a space has none to choose', () => {
    expect(lookKept('studio-alpha', JSON.stringify(DRAWN))).toBeUndefined();
  });
});

describe('the look survives the rest of the editor', () => {
  beforeEach(() => {
    sessionStorage.clear();
    brandEditor.open(ORG_ID, brand(DRAWN));
  });
  afterEach(() => {
    brandEditor.close();
    sessionStorage.clear();
  });

  it('every preset leaves it on', () => {
    expect(BRAND_PRESETS.length).toBeGreaterThan(5);
    for (const preset of BRAND_PRESETS) {
      expect(preset.tokenOverrides ?? {}, preset.id).not.toHaveProperty(
        LOOK_KEY
      );
      brandEditor.applyPreset(preset);
      expect(lookIn(MARROW, pending()), preset.id).toBe('drawn');
      expect(saves(DRAWN), preset.id).toBeUndefined();
    }
  });

  it('a fine-tune in either theme leaves it on', () => {
    for (const theme of ['light', 'dark'] as const) {
      brandEditor.setEditingTheme(theme);
      brandEditor.setThemeTokenOverride('heading-color', '#222222');
      brandEditor.setThemeTokenOverride('heading-color', null);
    }
    expect(lookIn(MARROW, pending())).toBe('drawn');
  });

  it('a save leaves it on, and says nothing about it', () => {
    brandEditor.updateField('primaryColor', '#111111');
    const sent = brandEditor.getSavePayload();
    if (!sent) throw new Error('The editor has no draft');
    brandEditor.markSaved(sent);
    expect(lookIn(MARROW, sent.tokenOverrides)).toBe('drawn');
    expect(saves(DRAWN)).toBeUndefined();
  });

  it('Reset all undoes an unsaved change of look, and only that far', () => {
    brandEditor.updateField('tokenOverrides', withLook(DRAWN, 'today'));
    expect(saves(DRAWN)).toBe('today');
    brandEditor.discard();
    expect(lookIn(MARROW, pending())).toBe('drawn');
  });

  it('a draft from before it was chosen is thrown away, not restored', () => {
    brandEditor.close();
    brandEditor.open(ORG_ID, brand({}));
    brandEditor.updateField('primaryColor', '#111111');
    flushSync();
    brandEditor.close();
    expect(brandEditor.open(ORG_ID, brand(DRAWN))).toBe('discarded');
    expect(lookIn(MARROW, pending())).toBe('drawn');
  });
});
