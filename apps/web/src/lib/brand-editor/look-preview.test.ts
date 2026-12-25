/**
 * Trying a look on in the framed preview: the page is drawn again when the
 * look on show is not the one asked for, and at no other edit.
 */
import { LOOK_KEY } from '@codex/validation/pure';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invalidate = vi.hoisted(() => vi.fn(async (_key: string) => {}));
vi.mock('$app/navigation', () => ({ invalidate }));

import { LOOK_PREVIEW, previewLook, setPreviewLook } from '$lib/look/preview';
import { brandEditor } from './brand-editor-store.svelte';
import { followLook, tryLook } from './look-preview';
import type { BrandEditorState } from './types';

const DRAWN = { [LOOK_KEY]: 'drawn' };
const marrow = (overrides: Record<string, string> = {}) => ({
  slug: 'of-blood-and-bones',
  brandFineTune: { tokenOverrides: JSON.stringify(overrides) },
});

describe('trying a look on', () => {
  beforeEach(() => {
    invalidate.mockClear();
    setPreviewLook(null);
  });
  afterEach(() => setPreviewLook(null));

  it('draws the page again in the look the draft holds, once', async () => {
    await tryLook(marrow(), DRAWN);
    expect(previewLook()).toBe('drawn');
    expect(invalidate.mock.calls).toEqual([[LOOK_PREVIEW]]);
    // A slider moves: the same look, so nothing is drawn again.
    await tryLook(marrow(), { ...DRAWN, 'heading-color': '#a80d14' });
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('puts the saved look back when the draft goes back to it', async () => {
    await tryLook(marrow(), DRAWN);
    await tryLook(marrow(), {});
    expect(previewLook()).toBeNull();
    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it('tries today’s on over a saved Drawn', async () => {
    await tryLook(marrow(DRAWN), DRAWN);
    expect(invalidate).not.toHaveBeenCalled();
    await tryLook(marrow(DRAWN), {});
    expect(previewLook()).toBe('today');
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('does nothing for a space that may not choose, or with no org', async () => {
    await tryLook({ ...marrow(), slug: 'studio-alpha' }, DRAWN);
    await tryLook(null, DRAWN);
    expect(previewLook()).toBeNull();
    expect(invalidate).not.toHaveBeenCalled();
  });
});

describe('the brand on a page that changes look', () => {
  const draft: BrandEditorState = {
    primaryColor: '#a80d14',
    secondaryColor: null,
    accentColor: null,
    backgroundColor: '#f4e8d2',
    fontBody: null,
    fontHeading: null,
    radius: 0.5,
    density: 1,
    logoUrl: null,
    tokenOverrides: { 'heading-color': '#123456' },
    darkOverrides: null,
    darkTokenOverrides: null,
  };
  let layout: HTMLElement;
  let unfollow = () => {};
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const worn = () => ({
    brand: layout.hasAttribute('data-org-brand'),
    ground: layout.hasAttribute('data-org-bg'),
    fineTuned: layout.getAttribute('style')?.includes('#123456') ?? false,
  });

  beforeEach(async () => {
    layout = document.createElement('div');
    layout.className = 'org-layout';
    document.body.appendChild(layout);
    unfollow = followLook();
    brandEditor.applyPreviewVars(draft);
    await settle();
  });
  afterEach(() => {
    unfollow();
    brandEditor.close();
    layout.remove();
  });

  it('comes off when the page is drawn, and goes back on after, with no edit between', async () => {
    expect(worn()).toEqual({ brand: true, ground: true, fineTuned: true });
    layout.setAttribute('data-look', 'drawn');
    await settle();
    expect(worn()).toEqual({ brand: false, ground: false, fineTuned: false });
    layout.removeAttribute('data-look');
    await settle();
    expect(worn()).toEqual({ brand: true, ground: true, fineTuned: true });
  });

  it('stays off through an edit made while the page is drawn', async () => {
    layout.setAttribute('data-look', 'drawn');
    await settle();
    brandEditor.updateField('primaryColor', '#111111');
    await settle();
    expect(worn()).toEqual({ brand: false, ground: false, fineTuned: false });
  });
});
