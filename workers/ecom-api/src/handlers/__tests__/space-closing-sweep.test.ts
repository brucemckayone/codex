/**
 * The hourly part of closing a space: it takes up what is left, in every space
 * that is closing, never on the bank payout's run, and never throws.
 */
import { isBankPayoutRun, PLANS_PER_RUN } from '@codex/subscription';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runSpaceClosingSweep } from '../space-closing-sweep';

const HOURLY = new Date('2027-01-12T14:00:00Z');
// 08:00 in London, in winter and in summer.
const BANK_PAYOUTS = ['2027-01-12T08:00:00Z', '2027-07-12T07:00:00Z'];

const carryOn = vi.fn();
const obs = { info: vi.fn(), error: vi.fn() };
const run = (at = HOURLY) =>
  runSpaceClosingSweep(
    { spaceClosing: { carryOn } } as unknown as Parameters<
      typeof runSpaceClosingSweep
    >[0],
    at,
    obs
  );

beforeEach(() => {
  vi.clearAllMocks();
  carryOn.mockResolvedValue({ done: 0, failed: 0, closed: 0 });
});

describe('runSpaceClosingSweep', () => {
  it('goes on in every closing space, up to the limits of a run', async () => {
    carryOn.mockResolvedValue({ done: 4, failed: 1, closed: 0 });
    await run();
    expect(carryOn.mock.calls).toEqual([
      [{ limit: PLANS_PER_RUN, budgetMs: 120_000 }],
    ]);
    expect(obs.info).toHaveBeenCalledWith('space closing sweep ran', {
      done: 4,
      failed: 1,
      closed: 0,
    });
  });

  it('says that a space with no plans was closed', async () => {
    carryOn.mockResolvedValue({ done: 0, failed: 0, closed: 1 });
    await run();
    expect(obs.info).toHaveBeenCalledOnce();
  });

  it('stays quiet when there is nothing to do', async () => {
    await run();
    expect(obs.info).not.toHaveBeenCalled();
    expect(obs.error).not.toHaveBeenCalled();
  });

  it.each(
    BANK_PAYOUTS
  )('leaves the run of %s to the bank payout', async (at) => {
    expect(isBankPayoutRun(new Date(at))).toBe(true);
    await run(new Date(at));
    expect(carryOn).not.toHaveBeenCalled();
  });

  it('a failure is logged, and never thrown', async () => {
    carryOn.mockRejectedValue(new Error('database asleep'));
    await expect(run()).resolves.toBeUndefined();
    expect(obs.error).toHaveBeenCalledExactlyOnceWith(
      'space closing sweep failed',
      { errorId: expect.any(String), error: 'database asleep' }
    );
  });
});
