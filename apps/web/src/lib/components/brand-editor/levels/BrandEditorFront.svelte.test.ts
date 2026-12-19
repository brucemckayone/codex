/**
 * "Your selling page" (Codex-4mxee.12.3): every control writes the store's
 * pending brand, and the choices that would break are greyed with why, from
 * what the framed Front reports it has. The REAL store and the real editor
 * model; only the remote (the picture upload) is a double.
 */
import { FOCUS_KEY, LEAD_KEY } from '@codex/validation';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BrandEditorState } from '$lib/brand-editor';
import { brandEditor, previewFrontFacts } from '$lib/brand-editor';
import type { FrontFacts } from '$lib/front/front-editor';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock(
  '$lib/remote/branding.remote',
  () => import('./__fixtures__/branding-front.mock.svelte')
);

// Shrinking is its own module's to test (shrink-photo.test.ts): here, only
// that the picked photo is shrunk before anything is decided or sent.
const shrink = vi.hoisted(() => ({
  to: null as File | null,
  inputs: [] as HTMLInputElement[],
}));
vi.mock('$lib/utils/shrink-photo', () => ({
  shrinkPhotoInput: async (input: HTMLInputElement) => {
    shrink.inputs.push(input);
    return shrink.to ?? input.files?.[0];
  },
}));

import {
  deleteCalls,
  reset,
  setUpload,
} from './__fixtures__/branding-front.mock.svelte';
import BrandEditorFront from './BrandEditorFront.svelte';

const ORG_ID = '00000000-0000-4000-8000-000000000000';

const saved = (over: Partial<BrandEditorState> = {}): BrandEditorState => ({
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
  front: {},
  ...over,
});

const BARE: FrontFacts = {
  film: false,
  filmFrame: false,
  picture: false,
  pictures: { work: false, portal: false, person: false },
  free: false,
  portal: false,
  subjects: false,
  person: false,
  several: false,
};

const radio = (group: string, value: string) => {
  const input = document.querySelector<HTMLInputElement>(
    `[data-fe="${group}"] input[type="radio"][value="${value}"]`
  );
  if (!input) throw new Error(`no ${group} radio ${value}`);
  return input;
};
const pick = (input: HTMLInputElement) => {
  input.checked = true;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
};
const block = (key: string) => {
  const row = document.querySelector<HTMLElement>(`[data-fe-block="${key}"]`);
  if (!row) throw new Error(`no block ${key}`);
  return row;
};

describe('BrandEditorFront', () => {
  let component: ReturnType<typeof mount> | null = null;
  const open = (over: Partial<BrandEditorState> = {}) => {
    brandEditor.open(ORG_ID, saved(over));
    component = mount(BrandEditorFront, { target: document.body });
    flushSync();
  };

  beforeEach(() => {
    reset();
    shrink.to = null;
    shrink.inputs = [];
    sessionStorage.clear();
    brandEditor.close();
    previewFrontFacts.current = null;
  });

  afterEach(() => {
    if (component) unmount(component);
    component = null;
    brandEditor.close();
    previewFrontFacts.current = null;
    document.body.innerHTML = '';
  });

  test('a look starts from its own layouts, and the ledger counts it', () => {
    open({ front: { layouts: { taste: 'list' } } });
    pick(radio('look', 'stage'));
    expect(brandEditor.pending?.front).toEqual({ look: 'stage' });
    expect(brandEditor.isDirty).toBe(true);
  });

  test('the words write as they are typed, and empty is not stored', () => {
    open({ front: { say: 'Old' } });
    const say = document.querySelector<HTMLInputElement>('input[name="say"]');
    if (!say) throw new Error('no headline');
    say.value = 'The body is the portal.';
    say.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(brandEditor.pending?.front?.say).toBe('The body is the portal.');
    expect(document.querySelector('[data-fe="words"] small')?.textContent).toBe(
      '23 of 80'
    );
    say.value = '';
    say.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(brandEditor.pending?.front).toEqual({});
  });

  test('focus and lead are two token keys; a focus puts the lead back', () => {
    open({ tokenOverrides: { [LEAD_KEY]: 'portal' } });
    pick(radio('focus', 'read'));
    expect(brandEditor.pending?.tokenOverrides).toEqual({
      [FOCUS_KEY]: 'read',
    });
    pick(radio('lead', 'idea'));
    expect(brandEditor.pending?.tokenOverrides).toEqual({
      [FOCUS_KEY]: 'read',
      [LEAD_KEY]: 'idea',
    });
  });

  test('before the preview reports, nothing is greyed by what the org has', () => {
    open();
    expect(radio('media', 'film').disabled).toBe(false);
    expect(radio('lead', 'portal').disabled).toBe(false);
  });

  test('what would break is greyed, with its reason beside it', () => {
    open({ front: { look: 'letter' } });
    previewFrontFacts.current = BARE;
    flushSync();
    const film = radio('media', 'film');
    expect(film.disabled).toBe(true);
    expect(
      document.getElementById(film.getAttribute('aria-describedby') ?? '')
        ?.textContent
    ).toBe('Needs a film. You have none yet.');
    expect(radio('media', 'world').disabled).toBe(true);
    expect(radio('lead', 'work').disabled).toBe(true);
    // Letter's words sit beside a picture; with none, centred.
    expect(block('top').querySelector('.fe__pick')?.textContent).toBe(
      'Centred'
    );
    expect(
      block('top').querySelector<HTMLInputElement>('input[value="side"]')
        ?.disabled
    ).toBe(true);
    expect(document.querySelector('[data-fe-fell="top"]')).not.toBeNull();
  });

  test('a reason that greys several choices is said once, and each points at it', () => {
    open();
    previewFrontFacts.current = { ...BARE, person: true }; // one person
    flushSync();
    const who = block('who');
    const reasons = [...who.querySelectorAll('.fe__na')].map(
      (p) => p.textContent
    );
    expect(reasons).toEqual([
      'With one person making the work, your page shows them in their own words.',
    ]);
    const radios = who.querySelectorAll<HTMLInputElement>(
      'input[type="radio"]'
    );
    expect(radios).toHaveLength(2);
    for (const r of radios) {
      expect(r.disabled).toBe(true);
      expect(
        document.getElementById(r.getAttribute('aria-describedby') ?? '')
          ?.textContent
      ).toBe(reasons[0]);
    }
  });

  test('a block’s layout and its switch', () => {
    open();
    const offer = block('offer').querySelector<HTMLInputElement>(
      'input[value="table"]'
    );
    if (!offer) throw new Error('no offer table');
    pick(offer);
    expect(brandEditor.pending?.front).toEqual({ layouts: { offer: 'table' } });

    const show = block('proof').querySelector<HTMLInputElement>(
      'input[type="checkbox"]'
    );
    if (!show) throw new Error('no proof switch');
    show.checked = false;
    show.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(brandEditor.pending?.front?.off).toEqual(['proof']);
    expect(block('proof').querySelector('.fe__pick')?.textContent).toBe(
      'Not shown'
    );
    // Always-there blocks have no switch.
    expect(block('offer').querySelector('input[type="checkbox"]')).toBeNull();
  });

  test('a quote is added only whole, with permission', () => {
    open();
    const q = block('proof');
    const text = q.querySelector<HTMLTextAreaElement>(
      '[data-fe="quote"] textarea'
    );
    const by = q.querySelector<HTMLInputElement>(
      '[data-fe="quote"] input:not([type])'
    );
    const ok = q.querySelector<HTMLInputElement>(
      '[data-fe="quote"] input[type="checkbox"]'
    );
    const add = q.querySelector<HTMLButtonElement>('[data-fe="quote"] button');
    if (!text || !by || !ok || !add) throw new Error('no quote form');
    text.value = 'It changed how I move.';
    text.dispatchEvent(new Event('input', { bubbles: true }));
    by.value = 'Ana';
    by.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(add.disabled).toBe(true);
    ok.checked = true;
    ok.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(add.disabled).toBe(false);
    add.click();
    flushSync();
    expect(brandEditor.pending?.front?.quotes).toEqual([
      { text: 'It changed how I move.', by: 'Ana', permission: true },
    ]);
  });

  test('a stored picture reloads the preview; taking it away does too', async () => {
    const onsaved = vi.fn();
    brandEditor.open(ORG_ID, saved());
    component = mount(BrandEditorFront, {
      target: document.body,
      props: { onsaved },
    });
    previewFrontFacts.current = { ...BARE, picture: true };
    flushSync();

    const file = document.querySelector<HTMLInputElement>(
      '[data-fe="picture"] input[type="file"]'
    );
    if (!file) throw new Error('no file input');
    const form = file.closest('form');
    if (!form) throw new Error('no form');
    const submit = vi.fn();
    form.requestSubmit = submit;
    Object.defineProperty(file, 'files', {
      value: [new File(['x'], 'p.png', { type: 'image/png' })],
    });
    file.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    setUpload(0, { success: true });
    flushSync();
    expect(onsaved).toHaveBeenCalledTimes(1);

    const away = [...document.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Take it away'
    );
    away?.click();
    await vi.waitFor(() => expect(onsaved).toHaveBeenCalledTimes(2));
    expect(deleteCalls).toEqual([ORG_ID]);
  });

  test('a phone photo over 5MB is shrunk, then sent, not refused', async () => {
    open();
    const file = document.querySelector<HTMLInputElement>(
      '[data-fe="picture"] input[type="file"]'
    );
    if (!file) throw new Error('no file input');
    const form = file.closest('form');
    if (!form) throw new Error('no form');
    const submit = vi.fn();
    form.requestSubmit = submit;
    const photo = new File([new Uint8Array(6 * 1024 * 1024)], 'IMG_0001.jpg', {
      type: 'image/jpeg',
    });
    shrink.to = new File(['small'], 'IMG_0001.jpg', { type: 'image/jpeg' });
    Object.defineProperty(file, 'files', { value: [photo] });
    file.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(shrink.inputs).toEqual([file]);
    expect(
      document.querySelector('[data-fe="picture"] [role="alert"]')
    ).toBeNull();
  });

  test('an SVG is refused before it is sent', () => {
    open();
    const file = document.querySelector<HTMLInputElement>(
      '[data-fe="picture"] input[type="file"]'
    );
    if (!file) throw new Error('no file input');
    const form = file.closest('form');
    if (!form) throw new Error('no form');
    const submit = vi.fn();
    form.requestSubmit = submit;
    Object.defineProperty(file, 'files', {
      value: [new File(['<svg/>'], 'p.svg', { type: 'image/svg+xml' })],
    });
    file.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(submit).not.toHaveBeenCalled();
    expect(
      document.querySelector('[data-fe="picture"] [role="alert"]')?.textContent
    ).toBe('A picture must be PNG, JPEG or WebP.');
  });
});
