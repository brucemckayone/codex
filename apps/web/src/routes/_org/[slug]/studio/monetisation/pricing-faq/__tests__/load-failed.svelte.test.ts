/**
 * Studio → Monetisation → Pricing FAQ: a failed read is not "no questions".
 *
 * A save sends the whole list. The page used to say "No questions yet" when the
 * read failed, with Add beside it: whoever added one and saved wrote over every
 * question that was there. Now it says that it couldn't load them, with Retry,
 * and nothing can be added until they are read.
 *
 * Mounts the real page; the read is a query as kit hands it to the page.
 */

import type { PricingFaqItem } from '@codex/validation';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  type KitQuery,
  kitQuery,
} from '$lib/components/studio/__fixtures__/kit-query.mock.svelte';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const remote = vi.hoisted(() => ({
  read: null as unknown,
  save: vi.fn(async (_input: { orgId: string; pricingFaq: string | null }) => ({
    success: true,
  })),
}));
vi.mock('$lib/remote/branding.remote', () => ({
  getPricingFaq: () => (remote.read as KitQuery<PricingFaqItem[]>).get(),
  updatePricingFaq: remote.save,
}));

import PricingFaqPage from '../+page.svelte';

const ORG = { id: '00000000-0000-4000-8000-000000000001' };
const CANCEL: PricingFaqItem = {
  id: '00000000-0000-4000-8000-000000000201',
  question: 'Can I cancel?',
  answer: 'Whenever you like.',
  order: 0,
};

let component: ReturnType<typeof mount> | null = null;
let read: KitQuery<PricingFaqItem[]>;

beforeEach(() => {
  read = kitQuery<PricingFaqItem[]>();
  remote.read = read;
  remote.save.mockClear();
  component = mount(PricingFaqPage, {
    target: document.body,
    props: { data: { org: ORG } } as never,
  });
  flushSync();
});

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const button = (name: string, scope: ParentNodeLike = document) =>
  [...scope.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === name
  );
type ParentNodeLike = Document | Element;
const alert = () =>
  document.querySelector('[data-testid="pricing-faq-load-error"]');
const settle = async () => {
  for (let turn = 0; turn < 4; turn++)
    await new Promise((r) => setTimeout(r, 0));
  flushSync();
};

/** Writes a question in the dialog and keeps it on the page. */
async function add(opener: string, question: string) {
  button(opener)?.click();
  flushSync();
  await vi.waitFor(() =>
    expect(document.querySelector('#faq-question')).not.toBeNull()
  );
  for (const [id, value] of [
    ['#faq-question', question],
    ['#faq-answer', 'An answer.'],
  ]) {
    const field = document.querySelector<HTMLInputElement>(id);
    if (!field) throw new Error(`no ${id}`);
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  flushSync();
  button(m.monetisation_faq_add())?.click();
  flushSync();
}
const sent = () => {
  const [input] = remote.save.mock.lastCall ?? [];
  return JSON.parse(input?.pricingFaq ?? '[]') as PricingFaqItem[];
};

describe('the read failed', () => {
  test('says so, and offers nothing that a save could write over them with', async () => {
    read.fail();
    await settle();
    expect(alert()?.textContent).toContain(m.monetisation_faq_load_failed());
    expect(text()).not.toContain(m.monetisation_faq_empty_title());
    expect(button(m.monetisation_faq_add_first())).toBeUndefined();
    expect(button(m.monetisation_faq_add_item())).toBeUndefined();
    expect(button(m.monetisation_faq_save_changes())).toBeUndefined();
  });

  test('Retry brings them, and a save then holds the old ones and the new one', async () => {
    read.fail();
    await settle();
    alert()?.querySelector('button')?.click();
    await settle();
    expect(text()).not.toContain(m.monetisation_faq_empty_title());
    read.land([CANCEL]);
    await settle();
    expect(alert()).toBeNull();
    expect(text()).toContain(CANCEL.question);

    await add(m.monetisation_faq_add_item(), 'Do you refund?');
    button(m.monetisation_faq_save_changes())?.click();
    await settle();
    expect(sent().map((one) => one.question)).toEqual([
      CANCEL.question,
      'Do you refund?',
    ]);
  });
});

describe('the read landed', () => {
  test('with none saved, says so and offers the first', async () => {
    read.land([]);
    await settle();
    expect(alert()).toBeNull();
    expect(text()).toContain(m.monetisation_faq_empty_title());
    expect(button(m.monetisation_faq_add_first())).toBeDefined();
  });

  test('a later read takes nothing away that is being written', async () => {
    read.land([CANCEL]);
    await settle();
    await add(m.monetisation_faq_add_item(), 'Do you refund?');
    void read.held().refresh();
    read.land([CANCEL]);
    await settle();
    expect(text()).toContain('Do you refund?');
  });
});
