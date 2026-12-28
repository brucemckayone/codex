/**
 * Deleting the account, on the account page: not while a plan still renews
 * (owner decision 2026-12-28). Each such plan is named, with where it stands
 * and the way to end it, in place of the form.
 *
 * Mounts the real component; `$app/*` is mocked.
 */
import type { AccountPlan } from '@codex/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { invalidateAll, submit } = vi.hoisted(() => ({
  invalidateAll: vi.fn(async () => {}),
  submit: { handler: null as null | (() => unknown) },
}));
vi.mock('$app/navigation', () => ({ invalidateAll }));
vi.mock('$app/state', () => ({
  page: { url: new URL('https://revelations.studio/account') },
}));
vi.mock('$app/forms', () => ({
  enhance: (_: HTMLFormElement, handler: () => unknown) => {
    submit.handler = handler;
    return {};
  },
}));

import DeleteAccount from '../DeleteAccount.svelte';

const JANUARY = '2027-01-14T09:00:00.000Z';
const SPACE = { name: 'Bone Deep', slug: 'bone-deep', closed: false };

const plan = (over: Partial<AccountPlan> = {}): AccountPlan => ({
  id: 'plan-1',
  kind: 'membership',
  name: 'Gold',
  interval: 'month',
  state: 'renews',
  renewsAt: JANUARY,
  openUntil: null,
  space: SPACE,
  ...over,
});
const portal = (over: Partial<AccountPlan> = {}): AccountPlan =>
  plan({ id: 'plan-2', kind: 'portal', name: 'The gathering', ...over });

let component: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-28T12:00:00.000Z') });
  invalidateAll.mockClear();
  submit.handler = null;
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

function show(plans: AccountPlan[] | null, message?: string) {
  component = mount(DeleteAccount, {
    target: document.body,
    props: { plans, message },
  });
  flushSync();
}

const clean = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const renewing = () =>
  [...document.querySelectorAll('[data-testid="account-renewing-plan"]')].map(
    (row) => ({
      says: clean(row.querySelector('span')),
      way: clean(row.querySelector('a')),
      leads: row.querySelector('a')?.href,
    })
  );
const form = () => document.querySelector('form');

describe('deleting the account', () => {
  it('names what still renews, and where each is ended, in place of the form', () => {
    show([
      plan(),
      portal({ state: 'due', renewsAt: null }),
      portal({
        id: 'plan-3',
        interval: 'year',
        state: 'held',
        renewsAt: null,
      }),
    ]);

    const way = {
      way: 'End it at Bone Deep',
      leads: 'https://bone-deep.revelations.studio/account/subscriptions',
    };
    expect(renewing()).toEqual([
      { says: 'Gold at Bone Deep · renews on 14 January 2027', ...way },
      {
        says: 'The gathering, monthly, at Bone Deep · a payment failed and is being tried again',
        ...way,
      },
      {
        says: 'The gathering, yearly, at Bone Deep · on hold while a payment is looked into',
        ...way,
      },
    ]);
    expect(document.body.textContent).toContain(m.account_delete_not_yet());
    expect(document.body.textContent).toContain(
      m.account_delete_not_yet_many()
    );
    expect(form()).toBeNull();
  });

  // The platform's own page has what a space doesn't show.
  it.each([
    ['a closed space', plan({ space: { ...SPACE, closed: true } })],
    ['no space', portal({ space: null })],
    ['a paused membership', plan({ state: 'paused', renewsAt: null })],
  ])('%s: the way leads to the plans page here', (_, one) => {
    show([one]);
    expect(renewing()).toMatchObject([
      {
        way: 'End it on your plans page',
        leads: expect.stringMatching(/\/account\/subscriptions$/),
      },
    ]);
    expect(renewing()[0]?.leads).not.toContain('bone-deep');
    expect(document.body.textContent).toContain(m.account_delete_not_yet_one());
  });

  it('a paused portal plan is ended in its space, which shows it', () => {
    show([portal({ state: 'paused', renewsAt: null })]);
    expect(renewing()[0]?.says).toBe(
      'The gathering, monthly, at Bone Deep · paused'
    );
    expect(renewing()[0]?.leads).toContain('bone-deep');
  });

  it('everything set to end: the form, and what they would give up', () => {
    show([
      plan({ state: 'ending', renewsAt: null, openUntil: JANUARY }),
      portal({ state: 'ending', renewsAt: null }),
    ]);

    expect(form()).not.toBeNull();
    expect(renewing()).toEqual([]);
    const left = document.querySelector(
      '[data-testid="account-delete-time-left"]'
    );
    expect(clean(left?.querySelector('p'))).toBe(m.account_delete_time_left());
    // One with nothing left of it is not among them.
    expect([...(left?.querySelectorAll('li') ?? [])].map(clean)).toEqual([
      'Gold at Bone Deep, until 14 January 2027',
    ]);
  });

  it.each([
    ['none', []],
    ['not read', null],
  ])('plans %s: the form alone', (_, plans) => {
    show(plans);
    expect(form()).not.toBeNull();
    expect(
      document.querySelector('[data-testid="account-delete-time-left"]')
    ).toBeNull();
    expect(document.body.textContent).not.toContain(m.account_delete_not_yet());
  });

  it('DELETE has to be typed', () => {
    show([]);
    const button = document.querySelector<HTMLButtonElement>(
      'button[type="submit"]'
    );
    const input = document.querySelector<HTMLInputElement>('#deleteConfirm');
    expect(button?.disabled).toBe(true);
    if (!input) throw new Error('no field');
    input.value = 'DELETE';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(button?.disabled).toBe(false);
  });

  it('refused: the plans are read again, and why stays said beside them', async () => {
    show([]);
    const after = submit.handler?.() as (answer: {
      result: { type: string };
      update: () => Promise<void>;
    }) => Promise<void>;
    const update = vi.fn(async () => {});
    await after({ result: { type: 'failure' }, update });
    expect(update).toHaveBeenCalledOnce();
    expect(invalidateAll).toHaveBeenCalledOnce();

    if (component) unmount(component);
    document.body.innerHTML = '';
    const why =
      "Your account wasn't deleted. Gold at Bone Deep still renews. End it first, then come back here.";
    show([plan()], why);
    expect(clean(document.querySelector('[role="alert"]'))).toBe(why);
    expect(renewing()).toHaveLength(1);
  });

  it('come back to from a space, it is read again', () => {
    show([plan()]);
    const back = (persisted: boolean) =>
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
    back(false);
    expect(invalidateAll).not.toHaveBeenCalled();
    back(true);
    expect(invalidateAll).toHaveBeenCalledOnce();
  });
});
