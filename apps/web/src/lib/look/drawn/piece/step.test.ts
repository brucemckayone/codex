/** The one thing to do now: every kind, every state, and never a price nobody gave. */
import { describe, expect, it } from 'vitest';
import type { PieceGate } from '$lib/piece/gate';
import {
  endOf,
  type Step,
  type StepFacts,
  stepOf,
  takesSaid,
  type Way,
} from './step';

const TO = {
  pricing: '/pricing?for=x',
  register: '/register?redirect=x',
  signIn: '/login?redirect=x',
  support: 'mailto:support',
};
const next = (gate: PieceGate, over: Partial<StepFacts> = {}): Step =>
  stepOf({
    kind: 'video',
    gate,
    had: 'free',
    holds: 'something',
    place: null,
    length: 1200,
    finished: null,
    signedIn: true,
    paywall: { kind: 'subscribe', plans: 'MARROW', fromPrice: '£15.00' },
    planCents: 1500,
    planRest: null,
    portal: { title: 'Bone Deep', href: '/journeys/bone-deep' },
    next: null,
    to: TO,
    ...over,
  });
const way = (one: Way | null) =>
  one && [one.words, 'act' in one ? one.act : one.href];
/** As it is read: the button, the quiet one, the line. */
const said = (step: Step) => [way(step.main), way(step.second), step.line];

const OPEN: PieceGate = { kind: 'open' };
const at = (positionSeconds: number, completed = false) => ({
  positionSeconds,
  durationSeconds: 1200,
  completed,
});

describe('open to them', () => {
  it('not begun: play it, or read it, and how it is theirs', () => {
    expect(said(next(OPEN))).toEqual([['Play', 'play'], null, 'Free.']);
    expect(said(next(OPEN, { kind: 'written', had: 'bought' }))).toEqual([
      ['Read', 'read'],
      null,
      'Yours to keep.',
    ]);
    expect(next(OPEN, { had: 'membership' }).line).toBe(
      'With your membership.'
    );
    expect(next(OPEN, { had: 'portal' }).line).toBe('With your portal.');
  });

  it('begun: carry on from there, or start again', () => {
    expect(said(next(OPEN, { place: at(480) }))).toEqual([
      ['Carry on from 8:00', 'play'],
      ['Start again', 'again'],
      '12 min left.',
    ]);
    expect(next(OPEN, { kind: 'written', place: at(480) }).main).toEqual({
      words: 'Read on',
      act: 'read',
    });
  });

  it('hardly begun is not begun', () => {
    expect(next(OPEN, { place: at(5) }).main).toEqual({
      words: 'Play',
      act: 'play',
    });
  });

  it('finished: again from its start, or on to the next', () => {
    const after = { title: 'Ocean Breath', href: '/content/ocean-breath' };
    expect(
      said(
        next(OPEN, {
          place: at(1190, true),
          finished: '3 days ago',
          next: after,
        })
      )
    ).toEqual([
      ['Play it again', 'again'],
      ['Next: Ocean Breath', '/content/ocean-breath'],
      'You finished it 3 days ago.',
    ]);
    expect(
      said(next(OPEN, { kind: 'written', place: at(1190, true) }))
    ).toEqual([['Read it again', 'again'], null, 'You have finished it.']);
  });

  it('with nothing in it yet, says so and offers nothing; not read, asks again', () => {
    expect(said(next(OPEN, { holds: 'nothing' }))).toEqual([
      null,
      null,
      'This film is not ready yet.',
    ]);
    expect(said(next(OPEN, { holds: 'unread', kind: 'audio' }))).toEqual([
      ['Try again', 'retry'],
      null,
      'This recording could not be read just now.',
    ]);
  });
});

describe('what would open it', () => {
  it('a plan, or keeping it too', () => {
    expect(said(next({ kind: 'plan', buyCents: 2999 }))).toEqual([
      ['Join for £15 a month', TO.pricing],
      ['or keep it for £29.99', 'buy'],
      'It comes with MARROW. Stop whenever you like.',
    ]);
    expect(next({ kind: 'plan', buyCents: null }).second).toBeNull();
  });

  it('a plan, to somebody signed out who may have one: the way in is there', () => {
    const out = { signedIn: false };
    expect(way(next({ kind: 'plan', buyCents: null }, out).second)).toEqual([
      'or sign in',
      TO.signIn,
    ]);
    expect(
      way(
        next(
          { kind: 'plan', buyCents: null },
          {
            ...out,
            paywall: { kind: 'loading', member: false },
            planCents: null,
          }
        ).second
      )
    ).toEqual(['or sign in', TO.signIn]);
    // Two ways and no more: where it can be kept, that is the second.
    expect(next({ kind: 'plan', buyCents: 2999 }, out).second?.words).toBe(
      'or keep it for £29.99'
    );
  });

  it('says what else the plan opens, when all of it was counted', () => {
    const line = (planRest: string | null) =>
      next({ kind: 'plan', buyCents: null }, { planRest }).line;
    expect(line('five other pieces and two portals')).toBe(
      'MARROW opens this, five other pieces and two portals. Stop whenever you like.'
    );
    expect(line('')).toBe('MARROW opens this. Stop whenever you like.');
    expect(line(null)).toBe('It comes with MARROW. Stop whenever you like.');
  });

  it('another plan than theirs, said as that', () => {
    expect(
      said(
        next(
          { kind: 'plan', buyCents: null },
          {
            paywall: {
              kind: 'upgrade',
              currentPlan: 'Basic',
              plans: 'MARROW',
              fromPrice: '£15.00',
            },
          }
        )
      )
    ).toEqual([
      ['See the plans', TO.pricing],
      null,
      'It comes with MARROW. You are on Basic.',
    ]);
  });

  it('a plan they are moving to: when it opens', () => {
    const paywall = {
      kind: 'moving',
      currentPlan: 'Basic',
      targetPlan: 'MARROW',
      date: '2027-01-20T00:00:00.000Z',
      upgradePlans: null,
      upgradeFromPrice: null,
    } as const;
    expect(said(next({ kind: 'plan', buyCents: null }, { paywall }))).toEqual([
      null,
      null,
      'It opens on 20 January, when you move to MARROW.',
    ]);
  });

  it('the plans on their way: its line waits, and nothing is named', () => {
    const step = next(
      { kind: 'plan', buyCents: null },
      { paywall: { kind: 'loading', member: false }, planCents: null }
    );
    expect(said(step)).toEqual([
      ['See the membership', TO.pricing],
      null,
      null,
    ]);
  });

  it('keeping it: here, or once they have joined', () => {
    const buy: PieceGate = { kind: 'buy', cents: 1299 };
    expect(said(next(buy))).toEqual([
      ['Keep it for £12.99', 'buy'],
      null,
      'One payment. Yours for good.',
    ]);
    expect(said(next(buy, { signedIn: false })).slice(0, 2)).toEqual([
      ['Keep it for £12.99', TO.register],
      ['or sign in', TO.signIn],
    ]);
  });

  it('joining, for a free film and for what followers have', () => {
    expect(said(next({ kind: 'signIn' }, { signedIn: false }))).toEqual([
      ['Join, and it is yours', TO.register],
      ['or sign in', TO.signIn],
      'It is free, for anybody who has joined.',
    ]);
    expect(way(next({ kind: 'followers' }).main)).toEqual([
      'Join, and it is yours',
      'join',
    ]);
  });

  it('its portal, by name; while that is not known it waits, and unread it still says so', () => {
    const only: PieceGate = { kind: 'portalOnly', priced: true };
    expect(said(next(only))).toEqual([
      ['Go to Bone Deep', '/journeys/bone-deep'],
      null,
      'It is part of Bone Deep, and opens there.',
    ]);
    expect(said(next(only, { portal: undefined }))).toEqual([null, null, null]);
    expect(said(next(only, { portal: null }))).toEqual([
      null,
      null,
      'It opens only inside its portal.',
    ]);
  });
});

it('a payment failed: to their card, and not to a page that would sell them the plan they have', () => {
  const step = next({
    kind: 'lost',
    by: 'payment_failed',
    under: { kind: 'plan', buyCents: null },
  });
  expect(step.main).toEqual({ words: 'Change card', act: 'card' });
  expect(step.second).toBeNull();
});

describe('never a price, and never a way to pay', () => {
  const under: PieceGate = { kind: 'buy', cents: 900 };
  it.each<[string, PieceGate]>([
    ['the check failed', { kind: 'checkFailed' }],
    ['a purchase is disputed', { kind: 'paused', by: 'purchase_dispute' }],
    ['a plan is disputed', { kind: 'paused', by: 'subscription_dispute' }],
    ['refunded', { kind: 'lost', by: 'refund', under }],
    ['taken away', { kind: 'lost', by: 'admin_revoke', under }],
    ['a payment failed', { kind: 'lost', by: 'payment_failed', under }],
    ['a plan ended', { kind: 'lost', by: 'subscription_deleted', under }],
    ['for the team', { kind: 'team' }],
    ['only in its portal', { kind: 'portalOnly', priced: true }],
    ['closed', { kind: 'closed' }],
    ['no reason given', { kind: 'locked' }],
  ])('%s', (_, gate) => {
    const step = next(gate);
    expect(JSON.stringify(step)).not.toMatch(/£|"buy"/);
    expect(step.line).toBeTruthy();
  });
});

describe('what it takes, in large', () => {
  const plans = 'Soul Path';
  const fromPrice = '£15.00';
  const none = { kind: 'subscribe', plans, fromPrice } as const;
  const has = {
    kind: 'upgrade',
    currentPlan: 'Basic',
    plans,
    fromPrice,
  } as const;

  it('is said as its card says it', () => {
    expect(takesSaid({ kind: 'signIn' }, none)).toBe('Free once you join');
    expect(takesSaid({ kind: 'followers' }, none)).toBe('Free once you join');
    expect(takesSaid({ kind: 'buy', cents: 799 }, none)).toBe('£7.99 to keep');
    expect(takesSaid({ kind: 'plan', buyCents: null }, none)).toBe(
      'With membership'
    );
    expect(takesSaid({ kind: 'plan', buyCents: 799 }, none)).toBe(
      'With membership, or £7.99 to keep'
    );
  });

  it('never tells a member that it takes a membership', () => {
    const plan = { kind: 'plan', buyCents: null } as const;
    expect(takesSaid(plan, has)).toBe('With another plan');
    expect(takesSaid(plan, { kind: 'unnamed', member: true })).toBe(
      'With another plan'
    );
    expect(takesSaid(plan, { kind: 'loading', member: false })).toBe(
      'With membership'
    );
  });

  it('is nothing where nothing is on offer', () => {
    for (const gate of [
      { kind: 'open' },
      { kind: 'checkFailed' },
      { kind: 'closed' },
      { kind: 'locked' },
      { kind: 'team' },
    ] as const) {
      expect(takesSaid(gate, none)).toBeNull();
    }
  });
});

describe('at the end of a preview', () => {
  const end = (gate: PieceGate, over: Partial<StepFacts> = {}) =>
    endOf(next(gate, over), TO.signIn);

  it('is the same step: buy it here, join here, or go where it leads', () => {
    expect(end({ kind: 'buy', cents: 799 }).action).toEqual({
      kind: 'buy',
      label: 'Keep it for £7.99',
    });
    expect(end({ kind: 'followers' }).action).toEqual({ kind: 'follow' });
    expect(end({ kind: 'plan', buyCents: null }).action).toEqual({
      kind: 'link',
      href: TO.pricing,
      label: 'Join for £15 a month',
    });
  });

  it('offers a stranger the way in, and only when that is the second one', () => {
    const stranger = { signedIn: false };
    expect(end({ kind: 'buy', cents: 799 }, stranger).signIn?.href).toBe(
      TO.signIn
    );
    expect(end({ kind: 'plan', buyCents: 799 }, stranger).signIn).toBeNull();
    expect(end({ kind: 'buy', cents: 799 }).signIn).toBeNull();
  });

  it('offers nothing where the page offers nothing', () => {
    expect(end({ kind: 'closed' }).action).toEqual({ kind: 'none' });
    expect(end({ kind: 'checkFailed' }).action).toEqual({ kind: 'none' });
  });
});
