/**
 * A plan's move, previewed then confirmed (Codex-4mxee.10.7): the
 * membership's dialog, for the membership and for a portal plan, with the
 * remotes mocked. Every state the brief names: monthly to yearly, yearly to
 * monthly (waits), a stale preview refused, not sold, past due, declined.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  type CommandAnswer,
  PlanChange,
  refusalOf,
} from './plan-change.svelte';

type Target = { id: string; interval: 'month' | 'year' };
type Preview = {
  amountDueCents: number;
  prorationDate: number;
  quote?: string;
  newRecurringAmountCents: number;
  takesEffect: 'now' | 'period_end';
};

const YEAR: Target = { id: 'cs-jade:year', interval: 'year' };
const MONTH: Target = { id: 'cs-jade:month', interval: 'month' };
const INTO_YEAR: Preview = {
  amountDueCents: 7787,
  prorationDate: 1764590400,
  quote: 'quote-1',
  newRecurringAmountCents: 8000,
  takesEffect: 'now',
};
const OUT_OF_YEAR: Preview = {
  amountDueCents: 0,
  prorationDate: 1764590400,
  newRecurringAmountCents: 800,
  takesEffect: 'period_end',
};

function flow(
  previews: CommandAnswer<Preview>[],
  commits: CommandAnswer<string>[] = []
) {
  const preview = vi.fn<(t: Target) => Promise<CommandAnswer<Preview>>>();
  for (const answer of previews) preview.mockResolvedValueOnce(answer);
  const commit =
    vi.fn<(t: Target, p: Preview) => Promise<CommandAnswer<string>>>();
  for (const answer of commits) commit.mockResolvedValueOnce(answer);
  const done = vi.fn();
  const unconfirmed = vi.fn(async () => {});
  return {
    change: new PlanChange<Target, Preview, string>({
      preview,
      commit,
      done,
      unconfirmed,
    }),
    preview,
    commit,
    done,
    unconfirmed,
  };
}

describe('PlanChange', () => {
  it('monthly to yearly: previews, then sends the preview back unchanged', async () => {
    const { change, preview, commit, done } = flow(
      [{ success: true, data: INTO_YEAR }],
      [{ success: true, data: 'the plan, yearly' }]
    );
    await change.choose(YEAR);
    expect(preview).toHaveBeenCalledWith(YEAR);
    expect(change.phase).toBe('ready');
    expect(change.preview).toEqual(INTO_YEAR);

    await change.confirm();
    expect(commit).toHaveBeenCalledWith(YEAR, INTO_YEAR);
    expect(done).toHaveBeenCalledWith('the plan, yearly', YEAR, INTO_YEAR);
    expect(change.phase).toBe('idle');
    expect(change.chosen).toBeNull();
  });

  it('yearly to monthly: the move waits, and the page takes the answer', async () => {
    const { change, done } = flow(
      [{ success: true, data: OUT_OF_YEAR }],
      [{ success: true, data: 'waiting for monthly' }]
    );
    await change.choose(MONTH);
    expect(change.preview?.takesEffect).toBe('period_end');
    await change.confirm();
    expect(done).toHaveBeenCalledWith(
      'waiting for monthly',
      MONTH,
      OUT_OF_YEAR
    );
  });

  it('a stale preview is refused: previewed again, says the price moved, nothing done', async () => {
    const fresh = { ...INTO_YEAR, amountDueCents: 7801, quote: 'quote-2' };
    const { change, preview, commit, done } = flow(
      [
        { success: true, data: INTO_YEAR },
        { success: true, data: fresh },
      ],
      [{ success: false, code: 'TIER_CHANGE_PREVIEW_EXPIRED', status: 409 }]
    );
    await change.choose(YEAR);
    await change.confirm();
    expect(preview).toHaveBeenCalledTimes(2);
    expect(change.phase).toBe('ready');
    expect(change.moved).toBe(true);
    expect(change.preview).toEqual(fresh);
    expect(done).not.toHaveBeenCalled();

    // Confirming again sends the NEW figures.
    commit.mockResolvedValueOnce({ success: true, data: 'yearly' });
    await change.confirm();
    expect(commit).toHaveBeenLastCalledWith(YEAR, fresh);
  });

  it('not sold both ways: the preview’s refusal says so', async () => {
    const { change } = flow([
      {
        success: false,
        code: 'CONFLICT',
        detailsCode: 'COURSE_PLAN_BILLING_NOT_SOLD',
        status: 409,
      },
    ]);
    await change.choose(YEAR);
    expect(change.phase).toBe('failed');
    expect(change.refusal).toBe('not-sold');
    expect(change.previewFailed).toBe(false);
  });

  it('past due: refused until the card is put right', async () => {
    const { change } = flow([
      {
        success: false,
        code: 'CONFLICT',
        detailsCode: 'COURSE_PLAN_PAYMENT_DUE',
        status: 409,
      },
    ]);
    await change.choose(YEAR);
    expect(change.refusal).toBe('due');
  });

  it('declined at confirm: the refusal’s words, nothing changes', async () => {
    const { change, done, unconfirmed } = flow(
      [{ success: true, data: INTO_YEAR }],
      [{ success: false, code: 'PAYMENT_REQUIRED', status: 402 }]
    );
    await change.choose(YEAR);
    await change.confirm();
    expect(change.phase).toBe('failed');
    expect(change.refusal).toBe('declined');
    expect(done).not.toHaveBeenCalled();
    expect(unconfirmed).not.toHaveBeenCalled();
  });

  it('confirmed and not answered: it is asked what is true, and nothing is left to confirm', async () => {
    const { change, commit, done, unconfirmed } = flow([
      { success: true, data: INTO_YEAR },
    ]);
    commit.mockRejectedValueOnce(new Error('Failed to fetch'));
    let read: () => void = () => {};
    unconfirmed.mockReturnValueOnce(
      new Promise((known) => {
        read = known;
      })
    );
    await change.choose(YEAR);
    const confirmed = change.confirm();
    await vi.waitFor(() =>
      expect(unconfirmed).toHaveBeenCalledWith(YEAR, INTO_YEAR)
    );
    // It is still being found out: no second Pay meanwhile.
    expect(change.phase).toBe('paying');
    read();
    await confirmed;
    expect(change.phase).toBe('idle');
    expect(change.refusal).toBeNull();
    expect(done).not.toHaveBeenCalled();
  });

  it('confirmed, it cannot be put away before the answer: the page shows what was paid for', async () => {
    const { change, preview, commit, done } = flow([
      { success: true, data: INTO_YEAR },
      { success: true, data: INTO_YEAR },
    ]);
    let answer: (a: CommandAnswer<string>) => void = () => {};
    commit.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    await change.choose(YEAR);
    const confirmed = change.confirm();
    change.notNow();
    await change.choose(MONTH);
    await change.choose(YEAR);
    await change.retry();
    expect(change.phase).toBe('paying');
    expect(change.chosen).toEqual(YEAR);
    expect(preview).toHaveBeenCalledTimes(1);
    answer({ success: true, data: 'the plan, yearly' });
    await confirmed;
    expect(done).toHaveBeenCalledExactlyOnceWith(
      'the plan, yearly',
      YEAR,
      INTO_YEAR
    );
    expect(change.phase).toBe('idle');
    // Answered: from here on it can be put away again.
    await change.choose(YEAR);
    change.notNow();
    expect(change.chosen).toBeNull();
  });

  it('a preview that could not be read: Pay stays off, Try again asks again', async () => {
    const { change, preview } = flow([
      { success: false, status: 500 },
      { success: true, data: INTO_YEAR },
    ]);
    await change.choose(YEAR);
    expect(change.previewFailed).toBe(true);
    await change.confirm();
    expect(change.phase).toBe('failed');
    await change.retry();
    expect(preview).toHaveBeenCalledTimes(2);
    expect(change.phase).toBe('ready');
  });

  it('a late preview for a choice already put away is ignored', async () => {
    let answer: (a: CommandAnswer<Preview>) => void = () => {};
    const preview = vi.fn(
      () =>
        new Promise<CommandAnswer<Preview>>((resolve) => {
          answer = resolve;
        })
    );
    const change = new PlanChange<Target, Preview, string>({
      preview,
      commit: vi.fn(),
      done: vi.fn(),
      unconfirmed: vi.fn(),
    });
    const asked = change.choose(YEAR);
    expect(change.phase).toBe('previewing');
    change.notNow();
    answer({ success: true, data: INTO_YEAR });
    await asked;
    expect(change.phase).toBe('idle');
    expect(change.preview).toBeNull();
  });

  it('choosing the same plan again puts it away', async () => {
    const { change } = flow([{ success: true, data: INTO_YEAR }]);
    await change.choose(YEAR);
    await change.choose(YEAR);
    expect(change.chosen).toBeNull();
  });
});

describe('refusalOf', () => {
  it('reads the code at either level', () => {
    expect(refusalOf({ code: 'TIER_CHANGE_PREVIEW_EXPIRED' })).toBe('stale');
    expect(
      refusalOf({ code: 'CONFLICT', detailsCode: 'TIER_CHANGE_CANCELLING' })
    ).toBe('cancelling');
    expect(refusalOf({ code: 'CONFLICT' })).toBe('refused');
  });
});
