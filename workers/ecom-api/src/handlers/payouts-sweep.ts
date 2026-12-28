/**
 * Pending Payouts Sweep Handler (Codex-vv77x)
 *
 * Drains pending payouts rows whose Connect account has since become
 * charges_enabled && payouts_enabled but whose account.updated webhook
 * never fired (webhook drop, capability-ricochet event without the
 * relevant previous_attributes, etc). Each run claims at most
 * `PAYOUTS_SWEEP_PAYEE_LIMIT` payees, so overlapping runs take different
 * ones (Codex-2hxff.13).
 *
 * Hybrid event+sweep resolution per Stripe docs (verified 2026-05-13):
 *   - account.updated webhook is primary (./connect-webhook.ts)
 *   - This sweep is the safety net: webhooks retry for 3 days then drop
 *
 * Consolidated into ecom-api 2026-05-13 so the Stripe cron colocates with
 * Stripe webhooks in a single Worker (no separate payouts-sweep deploy).
 *
 * The same wake first settles disputes whose webhook events were missed
 * (./dispute-reconcile.ts, Codex-2hxff.58), then runs the course off-sale, the
 * space closing (./space-closing-sweep.ts),
 * owed-duplicate and waiting-tier-move sweeps (Codex-2hxff.16), the price
 * moves (Codex-2hxff.86), and last, on the 08:00 London run, the daily bank
 * payout (Codex-2hxff.29).
 *
 * Error handling: NEVER throws. The function is invoked from
 * `scheduled()` inside a `waitUntil` chain — if we throw, the cron
 * invocation can crash mid-cycle and skip its observability logging.
 * All errors are logged via ObservabilityClient and counted in the
 * per-group `errors` field returned by the service method.
 */

import { ObservabilityClient } from '@codex/observability';
import { createStripeClient } from '@codex/purchase';
import type { Bindings } from '@codex/shared-types';
import { isBankPayoutRun, type SubscriptionService } from '@codex/subscription';
import {
  createWebhookServices,
  sendEmailToWorker,
  type WebhookServices,
} from '@codex/worker-utils';
import type Stripe from 'stripe';
import { runCourseOffSaleSweep } from './course-off-sale-sweep';
import { runDisputeReconcile } from './dispute-reconcile';
import { createAccessEffects } from './payment-webhook';
import { runSpaceClosingSweep } from './space-closing-sweep';

/** Default age threshold — only sweep rows old enough that the
 *  account.updated webhook would already have fired by now if it was
 *  going to. The webhook owns fresh rows; the sweep owns dropped events. */
const DEFAULT_OLDER_THAN_MINUTES = 15;

/** Payees claimed per hourly run (Codex-2hxff.13); the rest wait an hour,
 *  least recently checked first. */
export const PAYOUTS_SWEEP_PAYEE_LIMIT = 50;

/** A duplicate's refund is retried here once it is this old; a younger one is
 *  still the webhook's, which Stripe redelivers (Codex-2hxff.15). */
export const OWED_DUPLICATES_OLDER_THAN_MS = 60 * 60 * 1000;

/** Per kind of duplicate, per hourly run; anything left waits an hour. */
export const OWED_DUPLICATES_SWEEP_LIMIT = 50;

/** The one contract the purchase, tier and course-plan services share. */
interface OwedDuplicatesSettler {
  settleOwedDuplicates(params: {
    olderThanMs: number;
    limit: number;
  }): Promise<{
    settled: number;
    stillOwed: ReadonlyArray<{ id: string }>;
  }>;
}

interface SweepLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

export interface RunSweepDeps {
  /** The registry's SubscriptionService (see runScheduledPayoutsSweep). */
  subscription: Pick<
    SubscriptionService,
    'sweepUnresolvedPayouts' | 'retryFailedClawbacks'
  >;
  /** Observability client (PII-redacted) */
  obs: ObservabilityClient;
  /** Optional override for the age threshold (mainly for tests) */
  olderThanMinutes?: number;
  /** Optional override for the payees claimed per run (mainly for tests) */
  payeeLimit?: number;
  /**
   * The cron's own drain, ahead of the bank payout in the same wake: its
   * payout-released emails may name this morning's payout (review r2 LOW-1).
   */
  cronDrain?: boolean;
}

/**
 * Run the sweep. Returns the aggregate counters from
 * SubscriptionService.sweepUnresolvedPayouts; logs and swallows the
 * top-level error path (so the cron invocation cannot crash).
 */
export async function runPayoutsSweep(deps: RunSweepDeps): Promise<{
  groupsScanned: number;
  groupsResolved: number;
  groupsSkipped: number;
  errors: number;
} | null> {
  const {
    subscription,
    obs,
    olderThanMinutes = DEFAULT_OLDER_THAN_MINUTES,
    payeeLimit = PAYOUTS_SWEEP_PAYEE_LIMIT,
    cronDrain = false,
  } = deps;

  try {
    const result = await subscription.sweepUnresolvedPayouts(
      olderThanMinutes,
      payeeLimit,
      { cronDrain }
    );

    obs.info('payouts-sweep cron completed', {
      olderThanMinutes,
      payeeLimit,
      ...result,
    });

    await retryClawbacks(subscription, obs, olderThanMinutes);
    return result;
  } catch (error) {
    obs.error('payouts-sweep cron failed at top level', {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

/**
 * Retry clawback steps left `failed` (Codex-2hxff.8). Isolated from the payout
 * sweep: its failure is logged and never fails the cron.
 */
async function retryClawbacks(
  subscription: RunSweepDeps['subscription'],
  obs: ObservabilityClient,
  olderThanMinutes: number
): Promise<void> {
  try {
    const result = await subscription.retryFailedClawbacks(olderThanMinutes);
    obs.info('payouts-sweep cron retried failed clawbacks', {
      olderThanMinutes,
      ...result,
    });
  } catch (error) {
    obs.error('payouts-sweep cron could not retry failed clawbacks', {
      errorId: crypto.randomUUID(),
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * The alert for refunds still owed, per kind. Only the purchase kind can hold
 * a blocked sale of an item its buyer could not open (Codex-z1t3c), and its
 * entries say which they are (`blocked`); the plan kinds hold duplicates only.
 */
const STILL_OWED_ALERT = {
  purchase:
    'Refunds are still owed after the hourly retry (a duplicate payment, or an item no longer available): refund them by hand',
  subscription:
    'Duplicate refunds are still owed after the hourly retry: refund them by hand',
  courseSubscription:
    'Duplicate refunds are still owed after the hourly retry: refund them by hand',
} as const satisfies Record<
  'purchase' | 'subscription' | 'courseSubscription',
  string
>;

/**
 * Retry the refunds still owed on duplicates (Codex-2hxff.15): a second
 * purchase of an item, or a second subscription to an org or course plan,
 * whose refund was refused while Stripe redelivered its event, and then
 * stopped. The purchase kind also retries blocked sales of an item its buyer
 * could not open (Codex-z1t3c). Each kind runs on its own, so one failing
 * never stops the others, and nothing here fails the cron. What is still owed
 * afterwards is alerted with its ids, in its kind's words
 * (`STILL_OWED_ALERT`), for support to settle.
 */
export async function runOwedDuplicatesSweep(
  services: Record<
    'purchase' | 'subscription' | 'courseSubscription',
    OwedDuplicatesSettler
  >,
  obs: SweepLogger
): Promise<void> {
  for (const kind of [
    'purchase',
    'subscription',
    'courseSubscription',
  ] as const) {
    try {
      const result = await services[kind].settleOwedDuplicates({
        olderThanMs: OWED_DUPLICATES_OLDER_THAN_MS,
        limit: OWED_DUPLICATES_SWEEP_LIMIT,
      });
      if (result.settled > 0) {
        obs.info('owed duplicate refunds settled', {
          kind,
          settled: result.settled,
        });
      }
      if (result.stillOwed.length > 0) {
        obs.error(STILL_OWED_ALERT[kind], {
          errorId: crypto.randomUUID(),
          kind,
          stillOwed: result.stillOwed,
        });
      }
    } catch (error) {
      obs.error('owed duplicate refunds could not be retried', {
        errorId: crypto.randomUUID(),
        kind,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

/**
 * Flip the moves to a cheaper plan whose renewal is over an hour past and
 * that the webhook missed (Codex-2hxff.16, data design §5.2): at most
 * `TIER_MOVE_BACKSTOP_LIMIT` per run, oldest first, about two Stripe calls
 * each. It rides this hourly wake, so it adds no cron and no polling. What
 * is still waiting afterwards is alerted by the service. The run's
 * `scheduledTime` goes through: a move blocked by a deleted tier is alerted
 * once a day, counted in whole hours from it. Isolated like the other
 * sweeps: never the cron's failure.
 */
export async function runTierMoveBackstopSweep(
  subscription: Pick<SubscriptionService, 'runTierMoveBackstop'>,
  scheduledTime: Date,
  obs: SweepLogger
): Promise<void> {
  try {
    const result = await subscription.runTierMoveBackstop({
      now: scheduledTime,
    });
    if (result.checked > 0) {
      obs.info('tier move backstop ran', result);
    }
  } catch (error) {
    obs.error('tier_move.apply_failed', {
      errorId: crypto.randomUUID(),
      stage: 'backstop',
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Tell and move the people a price change recorded (Codex-2hxff.86, data
 * design §2.4): up to `PRICE_MOVES_PER_RUN` a run, notice first, then the
 * Stripe write. After the tier-move backstop, so a move that has just landed
 * is read as landed, and before the bank payout, which sizes itself to the
 * subrequests left. The service does nothing on the 08:00 London run, which
 * the bank payout has to itself. Isolated like the other sweeps: never the
 * cron's failure.
 */
export async function runPriceMovesSweep(
  subscription: Pick<SubscriptionService, 'runPriceMoves'>,
  scheduledTime: Date,
  obs: SweepLogger
): Promise<void> {
  try {
    await subscription.runPriceMoves(scheduledTime);
  } catch (error) {
    obs.error('payouts-sweep cron could not run the price moves', {
      errorId: crypto.randomUUID(),
      scheduledTime: scheduledTime.toISOString(),
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * The daily bank payout (Codex-2hxff.29), LAST in the hourly wake: a reversal
 * the clawback retry made this hour has landed before any balance is read,
 * and an old sale the drain released goes to the bank the same morning. Every
 * run hands over its `scheduledTime` and only the 08:00 London one pays (the
 * service decides), so there is no new cron. Isolated like the other sweeps:
 * its failure is an alert, never the cron's.
 */
export async function runBankPayoutsSweep(
  subscription: Pick<SubscriptionService, 'runBankPayouts'>,
  scheduledTime: Date,
  obs: SweepLogger
): Promise<void> {
  try {
    await subscription.runBankPayouts(scheduledTime);
  } catch (error) {
    obs.error('payouts-sweep cron could not run the bank payouts', {
      errorId: crypto.randomUUID(),
      scheduledTime: scheduledTime.toISOString(),
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Settle disputes whose webhook events were missed (Codex-2hxff.58,
 * ./dispute-reconcile.ts). Isolated like the clawback retry: its failure is
 * logged and never fails the cron, so the other sweeps still run. Access
 * effects and the late win's email go through the scheduled handler's own
 * bindings and `waitUntil`. The 08:00 London run looks for no late wins
 * (Codex-2hxff.70): the bank payout needs its subrequests.
 */
async function reconcileDisputes(
  env: Bindings,
  ctx: ExecutionContext,
  stripe: Stripe,
  services: WebhookServices['services'],
  obs: ObservabilityClient,
  scheduledTime: Date
): Promise<void> {
  try {
    await runDisputeReconcile({
      stripe,
      purchase: services.purchase,
      subscription: services.subscription,
      environment: env.ENVIRONMENT || 'development',
      obs,
      effects: createAccessEffects({
        kv: env.CACHE_KV,
        waitUntil: (promise) => ctx.waitUntil(promise),
        obs,
      }),
      mail: (params) => sendEmailToWorker(env, ctx, params),
      webAppUrl: env.WEB_APP_URL,
      lateWins: !isBankPayoutRun(scheduledTime),
    });
  } catch (error) {
    obs.error('payouts-sweep cron could not reconcile disputes', {
      errorId: crypto.randomUUID(),
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Scheduled-handler entry point. Validates required env vars (logs and exits
 * cleanly on missing config), builds the registry's services through the
 * webhook composition root (Codex-2hxff.54) — so the drain carries fee config
 * and the payout-released mailer, as routes do — and delegates to
 * `runPayoutsSweep`.
 *
 * Exposed as a function so the test suite can drive it without needing the
 * full `scheduled()` Cloudflare interface.
 */
export async function runScheduledPayoutsSweep(
  env: Bindings,
  ctx: ExecutionContext,
  deps?: {
    obs?: ObservabilityClient;
    stripe?: Stripe;
    olderThanMinutes?: number;
    payeeLimit?: number;
    /** The cron's `controller.scheduledTime`; decides the bank payout run. */
    scheduledTime?: number;
  }
): Promise<void> {
  const obs =
    deps?.obs ??
    new ObservabilityClient('ecom-api', env.ENVIRONMENT ?? 'development');
  const scheduledTime = new Date(deps?.scheduledTime ?? Date.now());

  // Guard against missing env vars — don't throw, log and exit.
  if (!env.DATABASE_URL || !env.STRIPE_SECRET_KEY) {
    obs.error('payouts-sweep: missing required env vars, skipping', {
      hasDatabaseUrl: Boolean(env.DATABASE_URL),
      hasStripeSecret: Boolean(env.STRIPE_SECRET_KEY),
    });
    return;
  }

  // Inside the try, so a client that cannot be built is logged through obs
  // and the run ends cleanly: every step below needs it.
  let stripe: Stripe;
  let webhookServices: WebhookServices;
  try {
    stripe = deps?.stripe ?? createStripeClient(env.STRIPE_SECRET_KEY);
    webhookServices = await createWebhookServices(env, ctx, { obs, stripe });
  } catch (error) {
    obs.error('payouts-sweep: could not build services, skipping', {
      errorId: crypto.randomUUID(),
      error: error instanceof Error ? error.message : String(error),
    });
    return;
  }

  try {
    // First, so a dispute whose events were missed holds (or releases) its
    // sale's unpaid slices before the drain below looks at them
    // (Codex-2hxff.58). Never throws.
    await reconcileDisputes(
      env,
      ctx,
      stripe,
      webhookServices.services,
      obs,
      scheduledTime
    );
    await runPayoutsSweep({
      subscription: webhookServices.services.subscription,
      obs,
      olderThanMinutes: deps?.olderThanMinutes,
      payeeLimit: deps?.payeeLimit,
      cronDrain: true,
    });
  } finally {
    // Same hourly wake (Codex-2hxff.64, Codex-2hxff.15, .86, .29): none
    // throws, so the pool is always released below. The bank payout goes
    // last.
    await runCourseOffSaleSweep(webhookServices.services, obs);
    await runSpaceClosingSweep(webhookServices.services, scheduledTime, obs);
    await runOwedDuplicatesSweep(webhookServices.services, obs);
    await runTierMoveBackstopSweep(
      webhookServices.services.subscription,
      scheduledTime,
      obs
    );
    await runPriceMovesSweep(
      webhookServices.services.subscription,
      scheduledTime,
      obs
    );
    await runBankPayoutsSweep(
      webhookServices.services.subscription,
      scheduledTime,
      obs
    );
    webhookServices.release();
  }
}

/**
 * Top-level `scheduled()` dispatcher for the ecom-api Worker.
 *
 * Currently routes all cron invocations to the payouts sweep. If we later
 * add more crons we discriminate by `controller.cron` here. The run's
 * `scheduledTime` goes through: the bank payout pays on the 08:00 London run.
 *
 * Wraps the sweep in `waitUntil` with `.catch()` so a slow sweep doesn't
 * get killed mid-flight and an unexpected rejection doesn't crash the
 * cron invocation silently.
 */
export function dispatchScheduled(
  controller: ScheduledController,
  env: Bindings,
  ctx: ExecutionContext
): void {
  ctx.waitUntil(
    runScheduledPayoutsSweep(env, ctx, {
      scheduledTime: controller.scheduledTime,
    }).catch((error: unknown) => {
      // runScheduledPayoutsSweep already swallows its own errors and logs
      // via ObservabilityClient — this .catch is the belt-and-braces guard
      // against future refactors that drop the inner try/catch.
      // eslint-disable-next-line no-console
      console.error('ecom-api scheduled waitUntil rejected', error);
    })
  );
}
