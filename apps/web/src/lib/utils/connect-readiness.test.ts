import { describe, expect, it } from 'vitest';
import {
  type ConnectReadinessStatus,
  connectQueryState,
  isConnectReady,
  moneyReadiness,
  payoutSetupHref,
  readPayouts,
} from './connect-readiness';

/** Fully-ready account; each test flips exactly one field to prove it gates. */
function ready(
  overrides: Partial<ConnectReadinessStatus> = {}
): ConnectReadinessStatus {
  return {
    isConnected: true,
    chargesEnabled: true,
    payoutsEnabled: true,
    status: 'active',
    ...overrides,
  };
}

describe('isConnectReady', () => {
  it('is true only when connected, charges + payouts enabled, and status active', () => {
    expect(isConnectReady(ready())).toBe(true);
  });

  it('is false when not connected', () => {
    expect(isConnectReady(ready({ isConnected: false }))).toBe(false);
  });

  it('is false when charges are disabled (mirrors backend requireActiveConnect)', () => {
    expect(isConnectReady(ready({ chargesEnabled: false }))).toBe(false);
  });

  it('is false when payouts are disabled (mirrors backend requireActiveConnect)', () => {
    expect(isConnectReady(ready({ payoutsEnabled: false }))).toBe(false);
  });

  it('is false for a non-active status even when charges + payouts are enabled', () => {
    for (const status of ['onboarding', 'restricted', 'disabled', null]) {
      expect(isConnectReady(ready({ status }))).toBe(false);
    }
  });

  it('is false for the default not-connected account shape', () => {
    expect(
      isConnectReady({
        isConnected: false,
        chargesEnabled: false,
        payoutsEnabled: false,
        status: null,
      })
    ).toBe(false);
  });
});

describe('connectQueryState', () => {
  // SvelteKit rejects a remote query with HttpError: { status, body: { message } }.
  const httpError = { status: 500, body: { message: 'Internal Error' } };

  it('is loading before the query exists or while its first read is in flight', () => {
    expect(connectQueryState(null).kind).toBe('loading');
    expect(connectQueryState({ current: undefined, loading: true }).kind).toBe(
      'loading'
    );
  });

  it('is failed, not "no account", when the read rejected', () => {
    const state = connectQueryState<ConnectReadinessStatus>({
      current: undefined,
      loading: false,
      error: httpError,
    });
    expect(state.kind).toBe('failed');
  });

  it('is failed for a plain Error rejection too (the batched path)', () => {
    expect(
      connectQueryState({
        current: undefined,
        error: new Error('Failed to execute batch query'),
      }).kind
    ).toBe('failed');
  });

  it('stays failed while a Retry is in flight (error clears only on success)', () => {
    expect(
      connectQueryState({ current: undefined, loading: true, error: httpError })
        .kind
    ).toBe('failed');
  });

  it('is ok with the status once it resolves, including a real "no account"', () => {
    const none = ready({ isConnected: false, status: null });
    const state = connectQueryState({ current: none, loading: false });
    expect(state).toEqual({ kind: 'ok', status: none });
  });

  it('keeps the last good status when a later refresh fails', () => {
    const state = connectQueryState({
      current: ready(),
      loading: false,
      error: httpError,
    });
    expect(state).toEqual({ kind: 'ok', status: ready() });
  });
});

describe('moneyReadiness', () => {
  const populated = { hasTiers: true, subscriberCount: 3 };
  const bare = { hasTiers: false, subscriberCount: 0 };

  it('reports ready only when Stripe is live and there are tiers and subscribers', () => {
    const r = moneyReadiness(ready(), populated);
    expect(r.state).toBe('ready');
    expect(r.blocking).toBe(false);
    expect(r.hasSubscribers).toBe(true);
  });

  it('resolves every stripe_* state BEFORE no_tiers', () => {
    // The ordering bug this guards: an org with neither Stripe nor tiers must
    // be told to connect Stripe, not to "add a tier" behind a disabled button.
    expect(moneyReadiness(ready({ isConnected: false }), bare).state).toBe(
      'stripe_missing'
    );
    expect(moneyReadiness(ready({ status: 'disabled' }), bare).state).toBe(
      'stripe_disabled'
    );
    expect(moneyReadiness(ready({ status: 'restricted' }), bare).state).toBe(
      'stripe_restricted'
    );
    expect(moneyReadiness(ready({ status: 'onboarding' }), bare).state).toBe(
      'stripe_incomplete'
    );
  });

  it('does not let a disabled account fall through to not-connected', () => {
    // `isConnected` stays true for a disabled account, so the naive check
    // rendered a neutral "Not connected" badge beside a "Continue Setup" button.
    const r = moneyReadiness(ready({ status: 'disabled' }), populated);
    expect(r.state).toBe('stripe_disabled');
    expect(r.tone).toBe('error');
    expect(r.blocking).toBe(true);
  });

  it('treats charges-off and payouts-off as incomplete, matching the backend gate', () => {
    expect(
      moneyReadiness(ready({ chargesEnabled: false }), populated).state
    ).toBe('stripe_incomplete');
    expect(
      moneyReadiness(ready({ payoutsEnabled: false }), populated).state
    ).toBe('stripe_incomplete');
  });

  it('surfaces an unverified status instead of an implied all-clear', () => {
    const r = moneyReadiness(
      ready({ requirementsFetchFailed: true }),
      populated
    );
    expect(r.state).toBe('stripe_unknown');
    expect(r.tone).toBe('info');
  });

  it('does NOT mark an unverified-but-active account as blocking', () => {
    // of-blood-and-bones: status active, charges + payouts enabled, but its
    // seeded acct_local_dev_obab cannot be verified against the real Stripe API
    // so `requirementsFetchFailed` is true. Treating that as blocking told a
    // fully-working org to "set up payments before you can be paid".
    const r = moneyReadiness(
      ready({ requirementsFetchFailed: true }),
      populated
    );
    expect(r.blocking).toBe(false);
  });

  it('ranks a known hard block above an unverified one', () => {
    const r = moneyReadiness(
      ready({ status: 'restricted', requirementsFetchFailed: true }),
      populated
    );
    expect(r.state).toBe('stripe_restricted');
  });

  it('carries hasSubscribers so a blocked org with real payers gets its own copy', () => {
    // studio-alpha today: two active subscriptions, zero Connect rows.
    const r = moneyReadiness(ready({ isConnected: false }), {
      hasTiers: true,
      subscriberCount: 2,
    });
    expect(r.state).toBe('stripe_missing');
    expect(r.hasSubscribers).toBe(true);
    expect(r.blocking).toBe(true);
  });

  it('falls to no_tiers then no_subscribers once Stripe is live', () => {
    expect(moneyReadiness(ready(), bare).state).toBe('no_tiers');
    expect(
      moneyReadiness(ready(), { hasTiers: true, subscriberCount: 0 }).state
    ).toBe('no_subscribers');
  });

  it('marks exactly the four money-cannot-move states as blocking', () => {
    for (const status of ['onboarding', 'restricted', 'disabled']) {
      expect(moneyReadiness(ready({ status }), populated).blocking).toBe(true);
    }
    expect(
      moneyReadiness(ready({ isConnected: false }), populated).blocking
    ).toBe(true);
    // Not blocking: unverified, nothing to sell, nobody buying, all good.
    expect(
      moneyReadiness(ready({ requirementsFetchFailed: true }), populated)
        .blocking
    ).toBe(false);
    expect(moneyReadiness(ready(), bare).blocking).toBe(false);
    expect(
      moneyReadiness(ready(), { hasTiers: true, subscriberCount: 0 }).blocking
    ).toBe(false);
    expect(moneyReadiness(ready(), populated).blocking).toBe(false);
  });
});

// The Publish step's and the content lists' one rule (Codex-a6ofh.2.6).
describe('readPayouts', () => {
  const connected = (chargesEnabled: boolean, payoutsEnabled: boolean) => ({
    isConnected: true,
    chargesEnabled,
    payoutsEnabled,
    status: 'active',
  });

  it('still loading is its own answer, never set up: each caller decides', () => {
    expect(readPayouts({ current: undefined, error: undefined })).toBe(
      'loading'
    );
    expect(readPayouts(null)).toBe('loading');
  });

  it('a read that failed is not read, never set up', () => {
    expect(
      readPayouts({
        current: undefined,
        error: { status: 503, body: { message: 'Down' } },
      })
    ).toBe('unread');
    expect(
      readPayouts({ current: { fetchFailed: true }, error: undefined })
    ).toBe('unread');
  });

  it('set up only when charges and payouts are both on', () => {
    expect(
      readPayouts({ current: connected(true, true), error: undefined })
    ).toBe('ready');
    expect(
      readPayouts({ current: connected(true, false), error: undefined })
    ).toBe('missing');
    expect(
      readPayouts({ current: connected(false, true), error: undefined })
    ).toBe('missing');
    expect(
      readPayouts({
        current: {
          isConnected: false,
          chargesEnabled: false,
          payoutsEnabled: false,
          status: null,
        },
        error: undefined,
      })
    ).toBe('missing');
  });

  // The publish gate (`assertCreatorCanBePaid`) reads the two flags only,
  // not the account's status, which `isConnectReady` also asks for.
  it("judges by the publish gate's two flags, not the account's status", () => {
    expect(
      readPayouts({
        current: { ...connected(true, true), status: 'restricted' },
        error: undefined,
      })
    ).toBe('ready');
  });
});

describe('payoutSetupHref: where whoever looks sets up their own payouts', () => {
  const at = (userRole?: string) => ({
    url: new URL('https://hollow-oak.revelations.studio/studio/content/c1'),
    data: { userRole },
  });

  it("is the space's money page for its owner", () => {
    expect(payoutSetupHref(true, at('owner'))).toBe('/studio/monetisation');
  });

  it.each([
    'creator',
    'admin',
  ])('is their own earnings page for a %s, who can set up nothing on it', (role) => {
    expect(payoutSetupHref(true, at(role))).toBe(
      'https://creators.revelations.studio/studio/earnings'
    );
  });

  it('is the earnings page for a piece of their own', () => {
    expect(payoutSetupHref(false, at())).toBe('/studio/earnings');
  });
});
