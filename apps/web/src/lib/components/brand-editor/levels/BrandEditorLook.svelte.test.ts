/**
 * How an org's pages look: the choice writes the draft (never the server), so
 * it previews and resets like any edit, and what a drawn look overrules is said
 * while it is on. The REAL store.
 */
import { LOOK_KEY, LOOKS } from '@codex/validation/pure';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { BrandEditorState } from '$lib/brand-editor';
import { brandEditor } from '$lib/brand-editor';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import BrandEditorLook from './BrandEditorLook.svelte';

const ORG_ID = '00000000-0000-4000-8000-000000000001';
const MARROW = 'of-blood-and-bones';
const NEIGHBOUR = { 'heading-color': '#a80d14' };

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

const radio = (value: string) => {
  const input = document.querySelector<HTMLInputElement>(
    `input[type="radio"][value="${value}"]`
  );
  if (!input) throw new Error(`no choice ${value}`);
  return input;
};
const pick = (value: string) => {
  radio(value).click();
  flushSync();
};
const note = () =>
  document.querySelector('[aria-live="polite"]')?.textContent?.trim() ?? null;

describe('BrandEditorLook', () => {
  let component: ReturnType<typeof mount> | null = null;
  const open = (tokenOverrides: Record<string, string | null>) => {
    brandEditor.open(ORG_ID, brand(tokenOverrides));
    component = mount(BrandEditorLook, {
      target: document.body,
      props: { slug: MARROW },
    });
    flushSync();
  };

  beforeEach(() => {
    sessionStorage.clear();
    brandEditor.close();
  });
  afterEach(() => {
    if (component) unmount(component);
    component = null;
    brandEditor.close();
    document.body.innerHTML = '';
  });

  test('offers every look, with today’s on until one is chosen', () => {
    open(NEIGHBOUR);
    expect(
      [...document.querySelectorAll<HTMLInputElement>('input')].map(
        (i) => i.value
      )
    ).toEqual([...LOOKS]);
    expect(radio('today').checked).toBe(true);
    expect(note()).toBe('');
  });

  test('Drawn goes to the draft beside what is there, and says what it overrules', () => {
    open(NEIGHBOUR);
    pick('drawn');
    expect(brandEditor.pending?.tokenOverrides).toEqual({
      ...NEIGHBOUR,
      [LOOK_KEY]: 'drawn',
    });
    expect(brandEditor.saved?.tokenOverrides).toEqual(NEIGHBOUR);
    expect(brandEditor.isDirty).toBe(true);
    expect(note()).toContain('your colour and font settings change nothing');
  });

  test('Today’s takes it back with the same control, leaving nothing to save', () => {
    open(NEIGHBOUR);
    pick('drawn');
    pick('today');
    expect(brandEditor.pending?.tokenOverrides).toEqual(NEIGHBOUR);
    expect(brandEditor.isDirty).toBe(false);
    expect(note()).toBe('');
  });

  test('follows the draft: Reset all puts the saved look back on the control', () => {
    open({ ...NEIGHBOUR, [LOOK_KEY]: 'drawn' });
    expect(radio('drawn').checked).toBe(true);
    pick('today');
    brandEditor.discard();
    flushSync();
    expect(radio('drawn').checked).toBe(true);
    expect(radio('today').checked).toBe(false);
  });
});
