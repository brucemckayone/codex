/**
 * The rail's Colours control offers the dark theme's ground (round B3,
 * decision 2, Codex-4mxee.2.3) under the Background colour, and only once the
 * org has a ground of its own: the dark theme then paints one made from it,
 * which the admin can change in the dark theme and go back to. Through the
 * real store; the OKLCH canvas is stubbed (the picker has its own suite).
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { BrandEditorState } from '$lib/brand-editor';
import { brandEditor } from '$lib/brand-editor';
import BrandEditorColors from './BrandEditorColors.svelte';

vi.mock(
  '$lib/components/brand-editor/color-picker/OklchColorPicker.svelte',
  () => import('$lib/components/brand-studio/rail/StubField.test.svelte')
);

const ORG_ID = 'org-colours';

function brand(
  backgroundColor: string | null,
  darkOverrides: BrandEditorState['darkOverrides'] = null
): BrandEditorState {
  return {
    primaryColor: '#CB213C',
    secondaryColor: null,
    accentColor: null,
    backgroundColor,
    fontBody: null,
    fontHeading: null,
    radius: 0.5,
    density: 1,
    logoUrl: null,
    tokenOverrides: {},
    darkOverrides,
    darkTokenOverrides: null,
    heroLayout: 'default',
  };
}

let component: ReturnType<typeof mount> | null = null;
function render(state: BrandEditorState) {
  brandEditor.open(ORG_ID, state);
  brandEditor.setEditingTheme('light');
  component = mount(BrandEditorColors, { target: document.body });
  flushSync();
}

const field = () => document.querySelector<HTMLElement>('[data-dark-ground]');
function button(name: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === name
  );
}
function press(name: string) {
  const found = button(name);
  if (!found) throw new Error(`no ${name} button`);
  found.click();
  flushSync();
}

afterEach(() => {
  if (component) unmount(component);
  component = null;
  brandEditor.setEditingTheme('light');
  brandEditor.close();
  // An unsaved draft is recovered by the next open() for the same org.
  sessionStorage.clear();
  document.body.innerHTML = '';
});

describe('the dark theme’s ground under the Background colour', () => {
  test('is not offered without a ground of the org’s own', () => {
    render(brand(null));
    press('Background');

    expect(field()).toBeNull();
    expect(document.body.textContent).toContain(
      'Using the theme’s default background'
    );
  });

  test('is offered under Background only', () => {
    render(brand('#F6EFE6'));
    expect(field()).toBeNull();

    press('Background');
    expect(field()?.dataset.darkGround).toBe('made');
    expect(field()?.textContent).toContain('Made from your background');
  });

  test('goes away with the ground', () => {
    render(brand('#F6EFE6'));
    press('Background');
    press('Clear background override');

    expect(field()).toBeNull();
  });

  test('is changed in the dark theme', () => {
    render(brand('#F6EFE6'));
    press('Background');
    press('Change in the dark theme');

    expect(brandEditor.editingTheme).toBe('dark');
    // Already in the dark theme: the picker above edits it.
    expect(button('Change in the dark theme')).toBeUndefined();
    expect(field()?.dataset.darkGround).toBe('made');
  });

  test('the org’s own goes back to the made one, keeping its other dark colours', () => {
    render(
      brand('#F6EFE6', { backgroundColor: '#102030', primaryColor: '#AABBCC' })
    );
    press('Background');
    expect(field()?.dataset.darkGround).toBe('own');
    expect(field()?.textContent).toContain('Your own colour');

    press('Use the one made from your background');
    expect(brandEditor.pending?.darkOverrides).toEqual({
      primaryColor: '#AABBCC',
    });
    expect(field()?.dataset.darkGround).toBe('made');
    expect(button('Use the one made from your background')).toBeUndefined();
  });
});
