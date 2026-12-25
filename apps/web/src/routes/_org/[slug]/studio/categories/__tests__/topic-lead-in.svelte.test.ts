/**
 * Studio categories: a topic's few words before its name ("To mend", before
 * "Grief").
 *
 * What matters is what the form would send. The update form keeps the stored
 * words when `leadIn` is left out and clears them when it is empty, so the box
 * must be there, filled, wherever it can be edited, and send nothing at all
 * where it is not shown. Mounts the real page; only the remote module is
 * stood in for.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock(
  '$lib/remote/categories.remote',
  () => import('./__fixtures__/categories-remote.mock.svelte')
);

import CategoriesPage from '../+page.svelte';
import type { MockCategory } from './__fixtures__/categories-remote.mock.svelte';
import {
  landCreateSuccess,
  reset,
  setCategories,
} from './__fixtures__/categories-remote.mock.svelte';

const topic = (over: Partial<MockCategory> = {}): MockCategory => ({
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Grief',
  slug: 'grief',
  description: null,
  leadIn: null,
  icon: null,
  coverImageKey: null,
  coverImageUrl: null,
  sortOrder: 0,
  ...over,
});

let component: ReturnType<typeof mount> | null = null;

function open(slug: string, categories: MockCategory[] = []) {
  setCategories(categories);
  component = mount(CategoriesPage, {
    target: document.body,
    props: {
      data: {
        orgId: '00000000-0000-4000-8000-000000000001',
        categories,
        org: { name: 'MARROW', slug },
      },
    } as never,
  });
  flushSync();
}

function choose(name: string) {
  [...document.querySelectorAll<HTMLButtonElement>('button')]
    .find((b) => b.textContent?.includes(name))
    ?.click();
  flushSync();
}

const box = () => document.querySelector<HTMLInputElement>('[name="leadIn"]');
/** What the form in the inspector would send. */
const sent = () =>
  new FormData(
    document.querySelector<HTMLFormElement>('form.category-form') ?? undefined
  );

function write(words: string) {
  const el = box();
  if (!el) throw new Error('no box');
  el.value = words;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

beforeEach(() => {
  reset();
  // jsdom has none, and the page scrolls to the inspector when it is below.
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

describe('a topic’s words before its name', () => {
  test('are shown as they are, counted against the limit, and sent as written', () => {
    open('of-blood-and-bones', [topic({ leadIn: 'To mend' })]);
    choose('Grief');
    expect(box()?.value).toBe('To mend');
    expect(box()?.maxLength).toBe(40);
    const hint = document.getElementById(
      box()?.getAttribute('aria-describedby') ?? ''
    );
    expect(hint?.textContent?.replace(/\s+/g, ' ')).toContain('7 of 40');
    write('To sit with');
    expect(hint?.textContent?.replace(/\s+/g, ' ')).toContain('11 of 40');
    expect(sent().get('leadIn')).toBe('To sit with');
  });

  test('another topic chosen shows its own words, not the last one’s', () => {
    open('of-blood-and-bones', [
      topic({ leadIn: 'To mend' }),
      topic({
        id: '22222222-2222-4222-8222-222222222222',
        name: 'Rest',
        slug: 'rest',
      }),
    ]);
    choose('Grief');
    choose('Rest');
    expect(sent().get('name')).toBe('Rest');
    expect(sent().get('leadIn')).toBe('');
  });

  test('a new topic can have them, and the next one starts empty', () => {
    open('of-blood-and-bones');
    write('To begin');
    expect(sent().get('leadIn')).toBe('To begin');
    landCreateSuccess(topic({ name: 'Breath', leadIn: 'To begin' }));
    flushSync();
    expect(box()?.value).toBe('');
  });

  test('any other space: no box, and nothing said of the words, so they are kept', () => {
    open('studio-alpha', [topic({ leadIn: 'To mend' })]);
    expect(box()).toBeNull();
    choose('Grief');
    expect(box()).toBeNull();
    expect(sent().get('name')).toBe('Grief');
    expect(sent().has('leadIn')).toBe(false);
  });
});
