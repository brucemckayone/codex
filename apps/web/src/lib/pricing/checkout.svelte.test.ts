import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { SubscriptionTier } from '$lib/types';
import { standingUnknown } from './refusal';

const { open, invalidateAll, replaceState, page } = vi.hoisted(() => ({
  open: vi.fn(),
  invalidateAll: vi.fn(),
  replaceState: vi.fn(),
  page: { state: {} as { planAsked?: boolean } },
}));
vi.mock('$app/navigation', () => ({ invalidateAll, replaceState }));
vi.mock('$app/state', () => ({ page }));
vi.mock('$lib/remote/subscription.remote', () => ({
  createSubscriptionCheckoutSession: open,
}));

import { createCheckout } from './checkout.svelte';

const tier = (id: string) => ({ id, name: id }) as SubscriptionTier;
const basic = tier('basic');
const pro = tier('pro');
let stop = () => {};

function setUp(
  over: { signedIn?: boolean; loadError?: boolean; at?: string } = {}
) {
  const leave = vi.fn();
  const refused = vi.fn();
  let made: ReturnType<typeof createCheckout> | undefined;
  stop = $effect.root(() => {
    made = createCheckout({
      standing: { loadError: over.loadError ?? false },
      tiers: () => [basic, pro],
      org: () => ({ id: 'org', name: 'Marrow' }),
      interval: () => 'year',
      signedIn: () => over.signedIn ?? true,
      at: () =>
        new URL(`http://space.test/pricing${over.at ?? '?for=salt-roads'}`),
      refused,
      leave,
    });
  });
  flushSync();
  if (!made) throw new Error('no checkout was made');
  return { checkout: made, leave, refused };
}

beforeEach(() => {
  open.mockReset();
  invalidateAll.mockReset();
  replaceState.mockReset();
  page.state = {};
});
afterEach(() => stop());

const fails = { success: false, code: 'INTERNAL_ERROR', status: 500 };

describe('joining a plan', () => {
  test('signed out: to sign in, and back to this plan on this billing', async () => {
    const { checkout, leave } = setUp({ signedIn: false });
    await checkout.subscribe(pro);
    expect(open).not.toHaveBeenCalled();
    expect(decodeURIComponent(leave.mock.calls[0]?.[0])).toBe(
      '/login?redirect=/pricing?tierId=pro&billingInterval=year&for=salt-roads'
    );
  });

  test('signed in: one checkout, for this plan on this billing', async () => {
    open.mockResolvedValue({ success: true, sessionUrl: 'https://pay.test' });
    const { checkout, leave } = setUp();
    await checkout.subscribe(pro);
    expect(open.mock.calls).toEqual([
      [{ tierId: 'pro', billingInterval: 'year', organizationId: 'org' }],
    ]);
    expect(leave).toHaveBeenCalledWith('https://pay.test');
  });

  test('one at a time, whichever plan and whichever button is pressed', async () => {
    let answer = (_: unknown) => {};
    open.mockReturnValueOnce(
      new Promise((done) => {
        answer = done;
      })
    );
    const { checkout } = setUp();
    const first = checkout.subscribe(pro);
    await checkout.subscribe(pro);
    await checkout.subscribe(basic);
    expect(open).toHaveBeenCalledTimes(1);
    expect(checkout.opening).toBe('pro');

    // Answered with a no, the next press is a new one.
    answer(fails);
    await first;
    open.mockResolvedValue(fails);
    await checkout.subscribe(basic);
    expect(open.mock.calls[1]?.[0].tierId).toBe('basic');
  });

  test('what they hold was not read: nothing is asked, and it says so', async () => {
    const { checkout, leave } = setUp({ loadError: true });
    await checkout.subscribe(pro);
    expect(open).not.toHaveBeenCalled();
    expect(leave).not.toHaveBeenCalled();
    expect(checkout.refusal).toEqual(standingUnknown());
  });
});

describe('a refusal', () => {
  test('is said, brought into view, and can be tried again', async () => {
    open.mockResolvedValue(fails);
    const { checkout, leave, refused } = setUp();
    await checkout.subscribe(pro);
    expect(checkout.refusal?.failed).toBe(true);
    expect(checkout.opening).toBeNull();
    expect(refused).toHaveBeenCalledTimes(1);
    expect(leave).not.toHaveBeenCalled();

    expect(checkout.retryable).toBe(true);
    checkout.retry();
    expect(checkout.refusal).toBeNull();
    expect(checkout.opening).toBe('pro');
    expect(open.mock.calls[1]?.[0].tierId).toBe('pro');
  });

  test('no answer at all is a failure too: the button is free, and it can be tried again', async () => {
    open.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const { checkout, leave, refused } = setUp();
    await checkout.subscribe(pro);
    expect(checkout.opening).toBeNull();
    expect(checkout.refusal).toMatchObject({ failed: true, retryable: true });
    expect(refused).toHaveBeenCalledTimes(1);
    expect(leave).not.toHaveBeenCalled();

    open.mockResolvedValue({ success: true, sessionUrl: 'https://pay.test' });
    expect(checkout.retryable).toBe(true);
    checkout.retry();
    await vi.waitFor(() => expect(leave).toHaveBeenCalled());
    expect(leave).toHaveBeenCalledWith('https://pay.test');
    expect(checkout.refusal).toBeNull();
  });

  test('help is offered at the third failure of one plan, not across two', async () => {
    open.mockResolvedValue(fails);
    const { checkout } = setUp();
    await checkout.subscribe(basic);
    await checkout.subscribe(pro);
    await checkout.subscribe(pro);
    expect(checkout.needsHelp).toBe(false);
    await checkout.subscribe(pro);
    expect(checkout.needsHelp).toBe(true);

    checkout.dismiss();
    expect(checkout.refusal).toBeNull();
    await checkout.subscribe(pro);
    expect(checkout.needsHelp).toBe(false);
  });
});

describe('back from Stripe, on a page the browser kept whole', () => {
  const shown = (persisted: boolean) =>
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));

  test('frees the button; a page that opens afresh changes nothing', async () => {
    open.mockResolvedValue({ success: true, sessionUrl: 'https://pay.test' });
    const { checkout } = setUp();
    await checkout.subscribe(pro);
    // They are on their way out, so it stays shut until they are back.
    expect(checkout.opening).toBe('pro');
    shown(false);
    expect(checkout.opening).toBe('pro');
    shown(true);
    expect(checkout.opening).toBeNull();
    expect(checkout.refusal).toBeNull();
  });

  test('is not listened for once the page is gone', () => {
    const off = vi.spyOn(window, 'removeEventListener');
    setUp();
    stop();
    expect(off).toHaveBeenCalledWith('pageshow', expect.any(Function));
    off.mockRestore();
  });
});

describe('a plan in the address', () => {
  const at = '?tierId=pro&for=salt-roads';

  test('is out of it before they leave, and what else is there stays', async () => {
    open.mockResolvedValue({ success: true, sessionUrl: 'https://pay.test' });
    const { checkout, leave } = setUp({ at });
    leave.mockImplementation(() =>
      expect(replaceState).toHaveBeenCalledWith('/pricing?for=salt-roads', {
        planAsked: true,
      })
    );
    checkout.comeBack('pro');
    // Kit throws if it is asked while the page still starts.
    expect(replaceState).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
  });

  test('that could not be taken out keeps nobody from paying', async () => {
    replaceState.mockImplementation(() => {
      throw new Error('before router is initialized');
    });
    open.mockResolvedValue({ success: true, sessionUrl: 'https://pay.test' });
    const { checkout, leave } = setUp({ at });
    await checkout.subscribe(pro);
    expect(leave).toHaveBeenCalledWith('https://pay.test');
  });

  test('stays while nothing was asked: what they hold was not read', async () => {
    const { checkout } = setUp({ at, loadError: true });
    checkout.comeBack('pro');
    expect(checkout.refusal).toEqual(standingUnknown());
    expect(replaceState).not.toHaveBeenCalled();
  });

  test('that was acted on opens nothing at Back', () => {
    page.state = { planAsked: true };
    const { checkout } = setUp({ at });
    checkout.comeBack('pro');
    expect(open).not.toHaveBeenCalled();
  });
});

describe('back from signing in', () => {
  test.each([
    ['with the plan they pressed, signed in', true, 'pro', 1],
    ['still signed out', false, 'pro', 0],
    ['with a plan no longer sold', true, 'gone', 0],
    ['with none', true, null, 0],
  ])('%s', (_name, signedIn, tierId, times) => {
    open.mockResolvedValue(fails);
    const { checkout, leave } = setUp({ signedIn });
    checkout.comeBack(tierId);
    expect(open).toHaveBeenCalledTimes(times);
    expect(leave).not.toHaveBeenCalled();
  });
});
