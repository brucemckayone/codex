/**
 * Hourly: what is left of the spaces that are closing
 * (docs/payments/closing-a-space.md). The owner's press works for a few
 * seconds; more plans than that, and one that failed, are here. Inside the
 * payouts sweep's wake, so it adds no cron trigger.
 *
 * Not on the 08:00 London run, which the bank payout has to itself.
 * Never throws: a failure is logged and the next hour goes on.
 */
import { isBankPayoutRun, PLANS_PER_RUN } from '@codex/subscription';
import type { WebhookServices } from '@codex/worker-utils';

const BUDGET_MS = 2 * 60 * 1000;

interface SweepLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

export async function runSpaceClosingSweep(
  services: Pick<WebhookServices['services'], 'spaceClosing'>,
  scheduledTime: Date,
  obs: SweepLogger
): Promise<void> {
  if (isBankPayoutRun(scheduledTime)) return;
  try {
    const result = await services.spaceClosing.carryOn({
      limit: PLANS_PER_RUN,
      budgetMs: BUDGET_MS,
    });
    if (result.done > 0 || result.failed > 0 || result.closed > 0) {
      obs.info('space closing sweep ran', result);
    }
  } catch (error) {
    obs.error('space closing sweep failed', {
      errorId: crypto.randomUUID(),
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
