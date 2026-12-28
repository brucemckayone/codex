/**
 * ecom-api payouts-sweep — handler tests (Codex-vv77x)
 *
 * Asserts the scheduled handler:
 *   - constructs SubscriptionService.sweepUnresolvedPayouts via injected deps
 *   - does NOT throw when the service rejects (cron crash protection)
 *   - exits cleanly when required env vars are missing
 *   - forwards `olderThanMinutes` override to the service
 *   - then retries failed refund clawbacks, isolated from the sweep
 *     (Codex-2hxff.8)
 *   - then cancels course subscriptions a creator's removal left, before
 *     the pool is released (Codex-2hxff.64)
 *   - first settles disputes whose webhook events were missed, before the
 *     drain; a reconcile that fails never fails the cron (Codex-2hxff.58)
 *
 * Consolidated into workers/ecom-api 2026-05-13. Lives alongside the Stripe
 * webhook handlers because the cron + the Stripe webhooks share an owner.
 */

import { createStripeClient, PurchaseService } from '@codex/purchase';
import {
  CourseSubscriptionService,
  PLANS_PER_RUN,
  SpaceClosingService,
  SubscriptionService,
} from '@codex/subscription';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from 'vitest';

// The real client, unless a test makes building it fail.
vi.mock('@codex/purchase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/purchase')>();
  return { ...actual, createStripeClient: vi.fn(actual.createStripeClient) };
});

import { createTestMoneyDeps } from '@codex/test-utils';
import { COURSE_OFF_SALE_SWEEP_LIMIT } from '../course-off-sale-sweep';
import {
  OWED_DUPLICATES_OLDER_THAN_MS,
  OWED_DUPLICATES_SWEEP_LIMIT,
  PAYOUTS_SWEEP_PAYEE_LIMIT,
  runOwedDuplicatesSweep,
  runPayoutsSweep,
  runPriceMovesSweep,
  runScheduledPayoutsSweep,
  runTierMoveBackstopSweep,
} from '../payouts-sweep';

/** A real instance whose sweep each test stubs on the prototype. */
function sweepService(): SubscriptionService {
  return new SubscriptionService(
    { db: {} as never, environment: 'test', ...createTestMoneyDeps() },
    {} as never
  );
}

function fakeCtx() {
  return {
    waitUntil: vi.fn(),
    passThroughOnException: vi.fn(),
  } as unknown as ExecutionContext & { waitUntil: ReturnType<typeof vi.fn> };
}

// Construct a minimal-ish Bindings stub. The handler reads DATABASE_URL,
// STRIPE_SECRET_KEY and ENVIRONMENT; the composition root it builds needs a
// valid DB_METHOD too (the pool is constructed, never dialled).
function makeEnv(
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    DB_METHOD: 'NEON_BRANCH',
    DATABASE_URL: 'postgres://test',
    STRIPE_SECRET_KEY: 'sk_test_123',
    ENVIRONMENT: 'test',
    ...overrides,
  };
}

/** A Stripe stub listing no dispute events (the reconcile's first source). */
function disputeEventsStripe(
  list = vi.fn().mockResolvedValue({ data: [], has_more: false })
) {
  return { events: { list } };
}

function makeObs(): {
  obs: {
    info: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };
} {
  return {
    obs: {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
  };
}

describe('ecom-api payouts-sweep handler', () => {
  // The cron also retries failed clawbacks after the sweep. These tests are
  // about the sweep, so the retry is a no-op here; its own tests are below.
  let clawbackRetry: MockInstance<SubscriptionService['retryFailedClawbacks']>;
  // So is the course off-sale sweep (Codex-2hxff.64), pinned in the
  // "invokes sweepUnresolvedPayouts" test below.
  let offSaleCancel: MockInstance<
    CourseSubscriptionService['cancelForCoursesOffSale']
  >;
  // And the space closing's, which has tests of its own.
  let closing: MockInstance<SpaceClosingService['carryOn']>;
  // And the dispute reconcile's first step (owner D34): no stale appeal mark
  // to clear.
  let staleMarks: MockInstance<PurchaseService['clearStaleDisputeAppealMarks']>;
  // And its second source (Codex-2hxff.58): no row of ours is final and
  // unapplied.
  let disputeRows: MockInstance<PurchaseService['findDisputesToReconcile']>;
  // And its third (Codex-2hxff.70): no lost row of ours to re-check.
  let lostRows: MockInstance<PurchaseService['findLostDisputesToRecheck']>;
  // And the daily bank payout (Codex-2hxff.29), pinned in its own tests.
  let bankPayouts: MockInstance<SubscriptionService['runBankPayouts']>;
  // And the waiting tier moves' backstop (Codex-2hxff.16): nothing due.
  let tierBackstop: MockInstance<SubscriptionService['runTierMoveBackstop']>;
  // And the price moves (Codex-2hxff.86): nothing claimed.
  let priceMoves: MockInstance<SubscriptionService['runPriceMoves']>;
  beforeEach(() => {
    priceMoves = vi
      .spyOn(SubscriptionService.prototype, 'runPriceMoves')
      .mockResolvedValue({
        ran: true,
        restarted: 0,
        reopened: 0,
        claimed: 0,
        scheduled: 0,
        unchanged: 0,
        skipped: 0,
        retrying: 0,
        deferred: 0,
        held: 0,
        stopped: 0,
        givenBack: 0,
        done: 0,
      });
    tierBackstop = vi
      .spyOn(SubscriptionService.prototype, 'runTierMoveBackstop')
      .mockResolvedValue({
        checked: 0,
        applied: 0,
        left: 0,
        blocked: 0,
        billingChecked: 0,
        rescheduled: 0,
      });
    bankPayouts = vi
      .spyOn(SubscriptionService.prototype, 'runBankPayouts')
      .mockResolvedValue(null);
    staleMarks = vi
      .spyOn(PurchaseService.prototype, 'clearStaleDisputeAppealMarks')
      .mockResolvedValue([]);
    disputeRows = vi
      .spyOn(PurchaseService.prototype, 'findDisputesToReconcile')
      .mockResolvedValue([]);
    lostRows = vi
      .spyOn(PurchaseService.prototype, 'findLostDisputesToRecheck')
      .mockResolvedValue([]);
    offSaleCancel = vi
      .spyOn(CourseSubscriptionService.prototype, 'cancelForCoursesOffSale')
      .mockResolvedValue({ cancelled: 0, failed: 0, remaining: 0 });
    closing = vi
      .spyOn(SpaceClosingService.prototype, 'carryOn')
      .mockResolvedValue({ done: 0, failed: 0, closed: 0 });
    clawbackRetry = vi
      .spyOn(SubscriptionService.prototype, 'retryFailedClawbacks')
      .mockResolvedValue({
        charges: 0,
        retried: 0,
        stillFailing: 0,
      });
  });
  afterEach(() => {
    clawbackRetry.mockRestore();
    offSaleCancel.mockRestore();
    closing.mockRestore();
    staleMarks.mockRestore();
    disputeRows.mockRestore();
    lostRows.mockRestore();
    bankPayouts.mockRestore();
    tierBackstop.mockRestore();
  });

  it('runPayoutsSweep delegates to SubscriptionService.sweepUnresolvedPayouts and logs the result', async () => {
    // Build a SubscriptionService-shaped stub by passing a pre-built db
    // that the real SubscriptionService constructor won't actually touch
    // (the service's sweep method makes drizzle calls — we don't reach
    // those because we're stubbing sweepUnresolvedPayouts directly).
    //
    // Easier: spy on SubscriptionService.prototype.sweepUnresolvedPayouts.
    const { SubscriptionService } = await import('@codex/subscription');
    const spy = vi
      .spyOn(SubscriptionService.prototype, 'sweepUnresolvedPayouts')
      .mockResolvedValue({
        groupsScanned: 3,
        groupsResolved: 2,
        groupsSkipped: 1,
        errors: 0,
      });

    const { obs } = makeObs();
    const result = await runPayoutsSweep({
      subscription: sweepService(),
      obs: obs as never,
      olderThanMinutes: 30,
    });

    expect(result).toEqual({
      groupsScanned: 3,
      groupsResolved: 2,
      groupsSkipped: 1,
      errors: 0,
    });
    // The run is bounded: the default payee limit is passed through.
    expect(spy).toHaveBeenCalledWith(30, PAYOUTS_SWEEP_PAYEE_LIMIT, {
      cronDrain: false,
    });
    expect(obs.info).toHaveBeenCalledWith(
      'payouts-sweep cron completed',
      expect.objectContaining({
        olderThanMinutes: 30,
        payeeLimit: PAYOUTS_SWEEP_PAYEE_LIMIT,
        groupsScanned: 3,
        groupsResolved: 2,
        groupsSkipped: 1,
        errors: 0,
      })
    );
    expect(obs.error).not.toHaveBeenCalled();

    spy.mockRestore();
  });

  it('runPayoutsSweep passes a payee limit override to the service (Codex-2hxff.13)', async () => {
    const { SubscriptionService } = await import('@codex/subscription');
    const spy = vi
      .spyOn(SubscriptionService.prototype, 'sweepUnresolvedPayouts')
      .mockResolvedValue({
        groupsScanned: 2,
        groupsResolved: 0,
        groupsSkipped: 2,
        errors: 0,
      });
    const { obs } = makeObs();

    await runPayoutsSweep({
      subscription: sweepService(),
      obs: obs as never,
      olderThanMinutes: 15,
      payeeLimit: 2,
    });

    expect(spy).toHaveBeenCalledWith(15, 2, { cronDrain: false });
    spy.mockRestore();
  });

  it('runPayoutsSweep swallows service-level errors and logs via obs.error (cron crash protection)', async () => {
    const { SubscriptionService } = await import('@codex/subscription');
    const spy = vi
      .spyOn(SubscriptionService.prototype, 'sweepUnresolvedPayouts')
      .mockRejectedValue(new Error('catastrophic failure (test)'));

    const { obs } = makeObs();
    const result = await runPayoutsSweep({
      subscription: sweepService(),
      obs: obs as never,
    });

    expect(result).toBeNull();
    expect(obs.error).toHaveBeenCalledWith(
      'payouts-sweep cron failed at top level',
      expect.objectContaining({
        error: 'catastrophic failure (test)',
      })
    );

    spy.mockRestore();
  });

  it('runScheduledPayoutsSweep exits cleanly when DATABASE_URL is missing and never touches the service', async () => {
    const { SubscriptionService } = await import('@codex/subscription');
    const spy = vi
      .spyOn(SubscriptionService.prototype, 'sweepUnresolvedPayouts')
      .mockResolvedValue({
        groupsScanned: 0,
        groupsResolved: 0,
        groupsSkipped: 0,
        errors: 0,
      });

    const { obs } = makeObs();
    const env = makeEnv({ DATABASE_URL: undefined });

    await runScheduledPayoutsSweep(env as never, fakeCtx(), {
      obs: obs as never,
    });

    expect(spy).not.toHaveBeenCalled();
    expect(obs.error).toHaveBeenCalledWith(
      'payouts-sweep: missing required env vars, skipping',
      expect.objectContaining({
        hasDatabaseUrl: false,
        hasStripeSecret: true,
      })
    );

    spy.mockRestore();
  });

  it('a Stripe client that cannot be built is logged through obs with an errorId, and the run ends cleanly', async () => {
    const sweep = vi.spyOn(
      SubscriptionService.prototype,
      'sweepUnresolvedPayouts'
    );
    vi.mocked(createStripeClient).mockImplementationOnce(() => {
      throw new Error('Stripe client failed (test)');
    });
    const { obs } = makeObs();

    await expect(
      runScheduledPayoutsSweep(makeEnv() as never, fakeCtx(), {
        obs: obs as never,
      })
    ).resolves.toBeUndefined();

    expect(obs.error).toHaveBeenCalledWith(
      'payouts-sweep: could not build services, skipping',
      {
        errorId: expect.any(String),
        error: 'Stripe client failed (test)',
      }
    );
    expect(sweep).not.toHaveBeenCalled();
    sweep.mockRestore();
  });

  it('runScheduledPayoutsSweep invokes sweepUnresolvedPayouts when env is configured', async () => {
    const { SubscriptionService } = await import('@codex/subscription');
    const spy = vi
      .spyOn(SubscriptionService.prototype, 'sweepUnresolvedPayouts')
      .mockResolvedValue({
        groupsScanned: 0,
        groupsResolved: 0,
        groupsSkipped: 0,
        errors: 0,
      });
    // The owed-duplicates retry (Codex-2hxff.15), on all three services.
    const nothingOwed = { settled: 0, stillOwed: [] };
    const owedSettlers = [
      vi
        .spyOn(PurchaseService.prototype, 'settleOwedDuplicates')
        .mockResolvedValue(nothingOwed),
      vi
        .spyOn(SubscriptionService.prototype, 'settleOwedDuplicates')
        .mockResolvedValue(nothingOwed),
      vi
        .spyOn(CourseSubscriptionService.prototype, 'settleOwedDuplicates')
        .mockResolvedValue(nothingOwed),
    ];

    const { obs } = makeObs();

    // A Stripe stub so no real client is built; the pool is constructed by
    // the composition root but never queried (the sweep is stubbed).
    const ctx = fakeCtx();
    const stripe = disputeEventsStripe();
    await runScheduledPayoutsSweep(makeEnv() as never, ctx, {
      stripe: stripe as never,
      obs: obs as never,
    });

    // Disputes whose events were missed are settled first, so a hold they
    // need is in place before the drain (Codex-2hxff.58).
    expect(stripe.events.list).toHaveBeenCalledOnce();
    expect(disputeRows).toHaveBeenCalledOnce();
    expect(stripe.events.list.mock.invocationCallOrder[0] ?? 0).toBeLessThan(
      spy.mock.invocationCallOrder[0] ?? 0
    );

    // Each owed duplicate retried once, an hour old or more, before the pool
    // goes back.
    for (const settler of owedSettlers) {
      expect(settler).toHaveBeenCalledExactlyOnceWith({
        olderThanMs: OWED_DUPLICATES_OLDER_THAN_MS,
        limit: OWED_DUPLICATES_SWEEP_LIMIT,
      });
      expect(settler.mock.invocationCallOrder[0]).toBeLessThan(
        ctx.waitUntil.mock.invocationCallOrder[0] ?? 0
      );
      settler.mockRestore();
    }
    expect(OWED_DUPLICATES_OLDER_THAN_MS).toBe(60 * 60 * 1000);

    expect(spy).toHaveBeenCalledTimes(1);
    // The cron's own drain: its emails may name this morning's bank payout,
    // which runs after it in the same wake (review r2 LOW-1).
    expect(spy).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), {
      cronDrain: true,
    });
    // Codex-2hxff.54: the sweep runs on the registry's SubscriptionService,
    // so a drained payout is split with configured fees and its payee gets
    // the payout-released email (Codex-2hxff.7, .13). It used to be built
    // with only { db, environment }.
    const sweptBy = spy.mock.contexts[0] as {
      feeConfig?: unknown;
      payoutMailer?: unknown;
    };
    expect(sweptBy.feeConfig).toBeDefined();
    expect(sweptBy.payoutMailer).toBeTypeOf('function');
    // The pool is handed back after the sweep, on waitUntil.
    expect(ctx.waitUntil).toHaveBeenCalledOnce();
    // The same wake cancels what a creator's removal left (Codex-2hxff.64),
    // every off-sale course, before the pool goes back.
    expect(offSaleCancel).toHaveBeenCalledWith({
      limit: COURSE_OFF_SALE_SWEEP_LIMIT,
    });
    expect(offSaleCancel.mock.invocationCallOrder[0]).toBeLessThan(
      ctx.waitUntil.mock.invocationCallOrder[0] ?? 0
    );
    // And goes on with the spaces that are closing, likewise.
    expect(closing).toHaveBeenCalledWith(
      expect.objectContaining({ limit: PLANS_PER_RUN })
    );
    expect(closing.mock.invocationCallOrder[0]).toBeLessThan(
      ctx.waitUntil.mock.invocationCallOrder[0] ?? 0
    );
    expect(obs.error).not.toHaveBeenCalled();

    spy.mockRestore();
  });

  describe('the daily bank payout (Codex-2hxff.29)', () => {
    /** Thu 14 Jan 2027, 08:00 London (GMT). */
    const LONDON_EIGHT = Date.UTC(2027, 0, 14, 8);

    it('runs LAST in the wake, with the cron’s scheduledTime, before the pool goes back', async () => {
      const { obs } = makeObs();
      const ctx = fakeCtx();
      const drain = vi
        .spyOn(SubscriptionService.prototype, 'sweepUnresolvedPayouts')
        .mockResolvedValue({
          groupsScanned: 0,
          groupsResolved: 0,
          groupsSkipped: 0,
          errors: 0,
        });
      const owed = vi
        .spyOn(CourseSubscriptionService.prototype, 'settleOwedDuplicates')
        .mockResolvedValue({ settled: 0, stillOwed: [] });
      const otherOwed = [
        vi
          .spyOn(PurchaseService.prototype, 'settleOwedDuplicates')
          .mockResolvedValue({ settled: 0, stillOwed: [] }),
        vi
          .spyOn(SubscriptionService.prototype, 'settleOwedDuplicates')
          .mockResolvedValue({ settled: 0, stillOwed: [] }),
      ];

      await runScheduledPayoutsSweep(makeEnv() as never, ctx, {
        stripe: disputeEventsStripe() as never,
        obs: obs as never,
        scheduledTime: LONDON_EIGHT,
      });

      expect(bankPayouts).toHaveBeenCalledExactlyOnceWith(
        new Date(LONDON_EIGHT)
      );
      const order = (mock: { mock: { invocationCallOrder: number[] } }) =>
        mock.mock.invocationCallOrder[0] ?? 0;
      const bank = order(bankPayouts);
      for (const before of [
        drain,
        clawbackRetry,
        offSaleCancel,
        owed,
        tierBackstop,
        priceMoves,
      ]) {
        expect(order(before)).toBeLessThan(bank);
      }
      // The price moves (Codex-2hxff.86) read a move the backstop just
      // landed as landed, on the cron's scheduled time: the service skips
      // the 08:00 London run itself.
      expect(order(tierBackstop)).toBeLessThan(order(priceMoves));
      expect(priceMoves).toHaveBeenCalledExactlyOnceWith(
        new Date(LONDON_EIGHT)
      );
      // The tier move backstop runs once a wake (Codex-2hxff.16), on the
      // cron's scheduled time: its once-a-day alert counts hours from it.
      expect(tierBackstop).toHaveBeenCalledExactlyOnceWith({
        now: new Date(LONDON_EIGHT),
      });
      expect(bank).toBeLessThan(order(ctx.waitUntil));
      expect(obs.error).not.toHaveBeenCalled();
      drain.mockRestore();
      owed.mockRestore();
      for (const settler of otherOwed) settler.mockRestore();
    });

    it('a bank payout run that fails is an alert; the other sweeps ran and the pool still goes back', async () => {
      bankPayouts.mockRejectedValue(new Error('database unavailable (test)'));
      const { obs } = makeObs();

      const ran = await cronWithStubbedSweeps(disputeEventsStripe(), obs, {
        scheduledTime: LONDON_EIGHT,
      });

      expect(obs.error).toHaveBeenCalledWith(
        'payouts-sweep cron could not run the bank payouts',
        {
          errorId: expect.any(String),
          scheduledTime: new Date(LONDON_EIGHT).toISOString(),
          error: 'database unavailable (test)',
        }
      );
      expect(ran).toEqual({
        drain: 1,
        offSale: 1,
        owed: [1, 1, 1],
        released: 1,
      });
    });

    it('only the run whose London hour is 8 pays: the other 23 return before any read', async () => {
      bankPayouts.mockRestore();
      const service = sweepService();
      for (const day of [Date.UTC(2027, 0, 14), Date.UTC(2026, 6, 15)]) {
        for (let hour = 0; hour < 24; hour++) {
          const at = new Date(day + hour * 60 * 60 * 1000);
          const londonEight =
            (day === Date.UTC(2027, 0, 14) && hour === 8) ||
            (day === Date.UTC(2026, 6, 15) && hour === 7);
          if (londonEight) {
            // It goes on to read the accounts: this stub db can't answer.
            await expect(service.runBankPayouts(at)).rejects.toThrow();
          } else {
            await expect(service.runBankPayouts(at)).resolves.toBeNull();
          }
        }
      }
      bankPayouts = vi
        .spyOn(SubscriptionService.prototype, 'runBankPayouts')
        .mockResolvedValue(null);
    });
  });

  /** The cron with every sweep but the dispute reconcile stubbed. */
  async function cronWithStubbedSweeps(
    stripe: unknown,
    obs: ReturnType<typeof makeObs>['obs'],
    extra: { scheduledTime?: number } = {}
  ) {
    const sweep = vi
      .spyOn(SubscriptionService.prototype, 'sweepUnresolvedPayouts')
      .mockResolvedValue({
        groupsScanned: 0,
        groupsResolved: 0,
        groupsSkipped: 0,
        errors: 0,
      });
    const nothingOwed = { settled: 0, stillOwed: [] };
    const owed = [
      vi
        .spyOn(PurchaseService.prototype, 'settleOwedDuplicates')
        .mockResolvedValue(nothingOwed),
      vi
        .spyOn(SubscriptionService.prototype, 'settleOwedDuplicates')
        .mockResolvedValue(nothingOwed),
      vi
        .spyOn(CourseSubscriptionService.prototype, 'settleOwedDuplicates')
        .mockResolvedValue(nothingOwed),
    ];
    const ctx = fakeCtx();
    const run = runScheduledPayoutsSweep(makeEnv() as never, ctx, {
      stripe: stripe as never,
      obs: obs as never,
      ...extra,
    });
    await expect(run).resolves.toBeUndefined();
    const ran = {
      drain: sweep.mock.calls.length,
      offSale: offSaleCancel.mock.calls.length,
      owed: owed.map((settler) => settler.mock.calls.length),
      released: ctx.waitUntil.mock.calls.length,
    };
    sweep.mockRestore();
    for (const settler of owed) settler.mockRestore();
    return ran;
  }

  it('a dispute reconcile whose sources both fail is logged with errorIds, and the drain and the other sweeps still run (Codex-2hxff.58)', async () => {
    disputeRows.mockRejectedValue(new Error('database unavailable (test)'));
    const { obs } = makeObs();

    const ran = await cronWithStubbedSweeps(
      disputeEventsStripe(
        vi.fn().mockRejectedValue(new Error('Stripe unavailable (test)'))
      ),
      obs
    );

    expect(ran).toEqual({ drain: 1, offSale: 1, owed: [1, 1, 1], released: 1 });
    expect(obs.error).toHaveBeenCalledWith(
      expect.stringContaining(
        "could not read a page of Stripe's dispute events"
      ),
      expect.objectContaining({
        errorId: expect.any(String),
        error: 'Stripe unavailable (test)',
      })
    );
    expect(obs.error).toHaveBeenCalledWith(
      expect.stringContaining('could not list unapplied disputes'),
      expect.objectContaining({
        errorId: expect.any(String),
        error: 'database unavailable (test)',
      })
    );
  });

  it('the 08:00 London run finds no new late wins; any other hour re-checks our lost disputes (Codex-2hxff.70)', async () => {
    /** Thu 14 Jan 2027, 08:00 and 09:00 London (GMT). */
    const LONDON_EIGHT = Date.UTC(2027, 0, 14, 8);
    const LONDON_NINE = Date.UTC(2027, 0, 14, 9);
    const { obs } = makeObs();

    await cronWithStubbedSweeps(disputeEventsStripe(), obs, {
      scheduledTime: LONDON_EIGHT,
    });
    expect(lostRows).not.toHaveBeenCalled();

    await cronWithStubbedSweeps(disputeEventsStripe(), obs, {
      scheduledTime: LONDON_NINE,
    });
    expect(lostRows).toHaveBeenCalledOnce();
    expect(obs.error).not.toHaveBeenCalled();
  });

  it('a dispute reconcile that throws outright is logged and never fails the cron (Codex-2hxff.58)', async () => {
    const { obs } = makeObs();
    // The reconcile's own summary log throwing: past every catch inside it.
    obs.info.mockImplementation((message: string) => {
      if (message === 'dispute reconcile completed') {
        throw new Error('logger unavailable (test)');
      }
    });

    const ran = await cronWithStubbedSweeps(disputeEventsStripe(), obs);

    expect(ran).toEqual({ drain: 1, offSale: 1, owed: [1, 1, 1], released: 1 });
    expect(obs.error).toHaveBeenCalledWith(
      'payouts-sweep cron could not reconcile disputes',
      expect.objectContaining({
        errorId: expect.any(String),
        error: 'logger unavailable (test)',
      })
    );
  });

  // ─────────────────────────────────────────────────────────────────────
  // Production edge cases (Codex-0pqnv)
  //
  // These tests lock the handler contract against three production scenarios
  // that the service tests cover at the impl level but the handler must
  // surface faithfully:
  //   - large-scale sweep (no truncation, no transform of large counters)
  //   - mixed-outcome batches (errors > 0 alongside resolved > 0 = success
  //     path, NOT obs.error — the service caught + counted the failures)
  //   - mid-batch Stripe timeout (per-group failure surfaces as result.errors
  //     and a successful-info log, not a top-level rejection)
  //
  // Per-row/per-group impl-level isolation is verified in
  // subscription-service.test.ts vv77x block — DO NOT duplicate it here.
  // ─────────────────────────────────────────────────────────────────────

  it('propagates large-scale sweep counters faithfully (500 groups, no truncation)', async () => {
    // Production scenario: a Connect-account outage backed up ~500 pending
    // groups, the sweep cron drained them all. Verify the handler does not
    // truncate, transform, or sample the counters before logging/returning.
    const { SubscriptionService } = await import('@codex/subscription');
    const largeCounters = {
      groupsScanned: 500,
      groupsResolved: 487,
      groupsSkipped: 10,
      errors: 3,
    };
    const spy = vi
      .spyOn(SubscriptionService.prototype, 'sweepUnresolvedPayouts')
      .mockResolvedValue(largeCounters);

    const { obs } = makeObs();
    const result = await runPayoutsSweep({
      subscription: sweepService(),
      obs: obs as never,
      olderThanMinutes: 15,
    });

    // Counters returned verbatim — no clamping, no shape change
    expect(result).toEqual(largeCounters);
    // Logged on the success path (obs.info), not the failure path (obs.error)
    expect(obs.info).toHaveBeenCalledWith(
      'payouts-sweep cron completed',
      expect.objectContaining({
        olderThanMinutes: 15,
        groupsScanned: 500,
        groupsResolved: 487,
        groupsSkipped: 10,
        errors: 3,
      })
    );
    expect(obs.error).not.toHaveBeenCalled();

    spy.mockRestore();
  });

  it('treats mixed-outcome batches (errors > 0 AND resolved > 0) as the success path — service already isolated per-group failures', async () => {
    // Production scenario: 10 groups, one group's Stripe call threw, the
    // other 9 resolved. The service caught + counted the one failure and
    // returned normally. The handler MUST log via obs.info (success path)
    // — NOT obs.error — because the sweep itself did not fail; it
    // partially completed, which is the documented contract.
    const { SubscriptionService } = await import('@codex/subscription');
    const mixed = {
      groupsScanned: 10,
      groupsResolved: 9,
      groupsSkipped: 0,
      errors: 1,
    };
    const spy = vi
      .spyOn(SubscriptionService.prototype, 'sweepUnresolvedPayouts')
      .mockResolvedValue(mixed);

    const { obs } = makeObs();
    const result = await runPayoutsSweep({
      subscription: sweepService(),
      obs: obs as never,
    });

    // result.errors AND result.groupsResolved both surface accurately
    expect(result).toEqual(mixed);
    expect(result?.errors).toBe(1);
    expect(result?.groupsResolved).toBe(9);
    // Critical: NOT routed to obs.error — the handler-level error path is
    // reserved for top-level rejections (DB outage, etc.), not per-group
    // failures the service already handled.
    expect(
      vi
        .mocked(obs.info)
        .mock.calls.filter(([m]) => m === 'payouts-sweep cron completed')
    ).toHaveLength(1);
    expect(obs.error).not.toHaveBeenCalled();

    spy.mockRestore();
  });

  it('surfaces mid-batch Stripe timeout — sweep returns errors > 0 without throwing, handler returns counters and logs info', async () => {
    // Production scenario: mid-batch, a single stripe.transfers.create or
    // accounts.retrieve rejects with a timeout. The service catches at the
    // per-group try/catch, increments `errors`, and proceeds. The handler
    // must:
    //   1. NOT see a thrown Error (service swallowed it)
    //   2. Return the partial-success counters
    //   3. Log on the success path with errors > 0 visible
    const { SubscriptionService } = await import('@codex/subscription');
    const timeoutOutcome = {
      groupsScanned: 5,
      groupsResolved: 4,
      groupsSkipped: 0,
      errors: 1, // the one group whose Stripe call timed out
    };
    const spy = vi
      .spyOn(SubscriptionService.prototype, 'sweepUnresolvedPayouts')
      .mockResolvedValue(timeoutOutcome);

    const { obs } = makeObs();
    const result = await runPayoutsSweep({
      subscription: sweepService(),
      obs: obs as never,
      olderThanMinutes: 30,
    });

    // Partial success — counters returned verbatim
    expect(result).toEqual(timeoutOutcome);
    // Success-path logging includes the error count so on-call can alert
    expect(obs.info).toHaveBeenCalledWith(
      'payouts-sweep cron completed',
      expect.objectContaining({
        olderThanMinutes: 30,
        errors: 1,
        groupsResolved: 4,
      })
    );
    // Top-level obs.error is reserved for sweep-itself-rejected, not
    // per-group timeouts that the service handled internally.
    expect(obs.error).not.toHaveBeenCalled();

    spy.mockRestore();
  });

  it('then retries failed refund clawbacks with the same age threshold, and logs the result (Codex-2hxff.8)', async () => {
    const sweep = vi
      .spyOn(SubscriptionService.prototype, 'sweepUnresolvedPayouts')
      .mockResolvedValue({
        groupsScanned: 0,
        groupsResolved: 0,
        groupsSkipped: 0,
        errors: 0,
      });
    clawbackRetry.mockResolvedValue({
      charges: 2,
      retried: 1,
      stillFailing: 1,
    });
    const { obs } = makeObs();

    await runPayoutsSweep({
      subscription: sweepService(),
      obs: obs as never,
      olderThanMinutes: 30,
    });

    expect(clawbackRetry).toHaveBeenCalledWith(30);
    expect(sweep.mock.invocationCallOrder[0] ?? 0).toBeLessThan(
      clawbackRetry.mock.invocationCallOrder[0] ?? 0
    );
    expect(obs.info).toHaveBeenCalledWith(
      'payouts-sweep cron retried failed clawbacks',
      expect.objectContaining({ charges: 2, retried: 1, stillFailing: 1 })
    );
    sweep.mockRestore();
  });

  it('a clawback retry that throws is logged and never fails the cron: the sweep result is still returned', async () => {
    const counters = {
      groupsScanned: 1,
      groupsResolved: 1,
      groupsSkipped: 0,
      errors: 0,
    };
    const sweep = vi
      .spyOn(SubscriptionService.prototype, 'sweepUnresolvedPayouts')
      .mockResolvedValue(counters);
    clawbackRetry.mockRejectedValue(new Error('database unavailable (test)'));
    const { obs } = makeObs();

    const result = await runPayoutsSweep({
      subscription: sweepService(),
      obs: obs as never,
    });

    expect(result).toEqual(counters);
    expect(obs.error).toHaveBeenCalledWith(
      'payouts-sweep cron could not retry failed clawbacks',
      expect.objectContaining({ error: 'database unavailable (test)' })
    );
    expect(obs.error).not.toHaveBeenCalledWith(
      'payouts-sweep cron failed at top level',
      expect.anything()
    );
    sweep.mockRestore();
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Owed duplicate refunds (Codex-2hxff.15, review R5)
//
// A duplicate whose refund was refused while Stripe redelivered its event is
// left owed once the redeliveries stop. The hourly wake retries the purchase,
// tier and course-plan ones, each on its own, and alerts what is still owed.
// ─────────────────────────────────────────────────────────────────────────

describe('runOwedDuplicatesSweep', () => {
  function settlers(
    overrides: Partial<
      Record<
        'purchase' | 'subscription' | 'courseSubscription',
        ReturnType<typeof vi.fn>
      >
    > = {}
  ) {
    const nothingOwed = () =>
      vi.fn().mockResolvedValue({ settled: 0, stillOwed: [] });
    const mocks = {
      purchase: overrides.purchase ?? nothingOwed(),
      subscription: overrides.subscription ?? nothingOwed(),
      courseSubscription: overrides.courseSubscription ?? nothingOwed(),
    };
    return {
      mocks,
      services: {
        purchase: { settleOwedDuplicates: mocks.purchase },
        subscription: { settleOwedDuplicates: mocks.subscription },
        courseSubscription: { settleOwedDuplicates: mocks.courseSubscription },
      },
    };
  }

  it('retries every kind an hour old or more, and alerts what is still owed with its ids', async () => {
    const { mocks, services } = settlers({
      purchase: vi.fn().mockResolvedValue({ settled: 2, stillOwed: [] }),
      subscription: vi.fn().mockResolvedValue({
        settled: 1,
        stillOwed: [{ id: 'sub_row_1', stripeSubscriptionId: 'sub_dup_1' }],
      }),
    });
    const { obs } = makeObs();

    await runOwedDuplicatesSweep(services, obs);

    for (const settle of Object.values(mocks)) {
      expect(settle).toHaveBeenCalledExactlyOnceWith({
        olderThanMs: 60 * 60 * 1000,
        limit: OWED_DUPLICATES_SWEEP_LIMIT,
      });
    }
    expect(obs.info).toHaveBeenCalledWith('owed duplicate refunds settled', {
      kind: 'purchase',
      settled: 2,
    });
    // A plan kind holds duplicates only, so its alert names nothing else.
    expect(obs.error).toHaveBeenCalledExactlyOnceWith(
      'Duplicate refunds are still owed after the hourly retry: refund them by hand',
      {
        errorId: expect.any(String),
        kind: 'subscription',
        stillOwed: [{ id: 'sub_row_1', stripeSubscriptionId: 'sub_dup_1' }],
      }
    );
  });

  it('the purchase alert names both kinds it retries, and each row says which it is (Codex-z1t3c)', async () => {
    const stillOwed = [
      { id: 'row_dup', stripePaymentIntentId: 'pi_dup', blocked: 'duplicate' },
      {
        id: 'row_gone',
        stripePaymentIntentId: 'pi_gone',
        blocked: 'unavailable',
      },
    ];
    const { services } = settlers({
      purchase: vi.fn().mockResolvedValue({ settled: 0, stillOwed }),
      courseSubscription: vi.fn().mockResolvedValue({
        settled: 0,
        stillOwed: [{ id: 'csub_row_1' }],
      }),
    });
    const { obs } = makeObs();

    await runOwedDuplicatesSweep(services, obs);

    expect(obs.error).toHaveBeenCalledTimes(2);
    expect(obs.error).toHaveBeenCalledWith(
      'Refunds are still owed after the hourly retry (a duplicate payment, or an item no longer available): refund them by hand',
      { errorId: expect.any(String), kind: 'purchase', stillOwed }
    );
    expect(obs.error).toHaveBeenCalledWith(
      'Duplicate refunds are still owed after the hourly retry: refund them by hand',
      {
        errorId: expect.any(String),
        kind: 'courseSubscription',
        stillOwed: [{ id: 'csub_row_1' }],
      }
    );
  });

  it('one kind failing never stops the others, and never throws', async () => {
    const { mocks, services } = settlers({
      purchase: vi.fn().mockRejectedValue(new Error('database unavailable')),
    });
    const { obs } = makeObs();

    await expect(
      runOwedDuplicatesSweep(services, obs)
    ).resolves.toBeUndefined();

    expect(mocks.subscription).toHaveBeenCalledOnce();
    expect(mocks.courseSubscription).toHaveBeenCalledOnce();
    expect(obs.error).toHaveBeenCalledExactlyOnceWith(
      'owed duplicate refunds could not be retried',
      expect.objectContaining({
        errorId: expect.any(String),
        kind: 'purchase',
        error: 'database unavailable',
      })
    );
  });

  it('nothing settled and nothing owed logs nothing', async () => {
    const { services } = settlers();
    const { obs } = makeObs();

    await runOwedDuplicatesSweep(services, obs);

    expect(obs.info).not.toHaveBeenCalled();
    expect(obs.error).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────
// runTierMoveBackstopSweep (Codex-2hxff.16, data design §5.2): the hourly
// backstop for a waiting tier move the renewal webhook did not flip. The
// service alerts what is left; the sweep only reports and isolates.
// ─────────────────────────────────────────────────────────────────────────

describe('runTierMoveBackstopSweep', () => {
  it('reports a run that checked something', async () => {
    const runTierMoveBackstop = vi
      .fn()
      .mockResolvedValue({ checked: 4, applied: 2, left: 1, blocked: 1 });
    const { obs } = makeObs();
    const at = new Date(Date.UTC(2027, 0, 14, 9));

    await runTierMoveBackstopSweep({ runTierMoveBackstop }, at, obs);

    expect(runTierMoveBackstop).toHaveBeenCalledExactlyOnceWith({ now: at });
    expect(obs.info).toHaveBeenCalledWith('tier move backstop ran', {
      checked: 4,
      applied: 2,
      left: 1,
      blocked: 1,
    });
    expect(obs.error).not.toHaveBeenCalled();
  });

  it('says nothing when nothing was due', async () => {
    const { obs } = makeObs();

    await runTierMoveBackstopSweep(
      {
        runTierMoveBackstop: vi
          .fn()
          .mockResolvedValue({ checked: 0, applied: 0, left: 0, blocked: 0 }),
      },
      new Date(),
      obs
    );

    expect(obs.info).not.toHaveBeenCalled();
  });

  it('a backstop that throws is one alert with an errorId, never the cron’s failure', async () => {
    const { obs } = makeObs();

    await expect(
      runTierMoveBackstopSweep(
        {
          runTierMoveBackstop: vi
            .fn()
            .mockRejectedValue(new Error('database unavailable (test)')),
        },
        new Date(),
        obs
      )
    ).resolves.toBeUndefined();

    expect(obs.error).toHaveBeenCalledExactlyOnceWith(
      'tier_move.apply_failed',
      {
        errorId: expect.any(String),
        stage: 'backstop',
        error: 'database unavailable (test)',
      }
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────
// runPriceMovesSweep (Codex-2hxff.86, data design §2.4): the hourly step that
// tells and moves the people a price change recorded. The service records
// and alerts; the sweep only hands over the scheduled time and isolates.
// ─────────────────────────────────────────────────────────────────────────

describe('runPriceMovesSweep', () => {
  it("hands the service the cron's scheduled time", async () => {
    const runPriceMoves = vi.fn().mockResolvedValue({ ran: true });
    const { obs } = makeObs();
    const at = new Date(Date.UTC(2027, 0, 14, 9));

    await runPriceMovesSweep({ runPriceMoves }, at, obs);

    expect(runPriceMoves).toHaveBeenCalledExactlyOnceWith(at);
    expect(obs.error).not.toHaveBeenCalled();
  });

  it('a run that throws is one alert with an errorId, never the cron’s failure', async () => {
    const { obs } = makeObs();
    const at = new Date(Date.UTC(2027, 0, 14, 9));

    await expect(
      runPriceMovesSweep(
        {
          runPriceMoves: vi
            .fn()
            .mockRejectedValue(new Error('database unavailable (test)')),
        },
        at,
        obs
      )
    ).resolves.toBeUndefined();

    expect(obs.error).toHaveBeenCalledExactlyOnceWith(
      'payouts-sweep cron could not run the price moves',
      {
        errorId: expect.any(String),
        scheduledTime: at.toISOString(),
        error: 'database unavailable (test)',
      }
    );
  });
});
