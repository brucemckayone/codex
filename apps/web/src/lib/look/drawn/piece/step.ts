/**
 * THE NEXT STEP on a piece: the one thing to do now, a quiet second one where
 * there is one, and a line. Every kind and every state is answered here and
 * nowhere else: the head of its page, what stands on its picture, and the end
 * of a preview all ask this.
 *
 * What is open, and what would open it, is the app's (`$lib/piece/gate`). Only
 * the wording is here. Never a price where the gate gives none.
 */

import type { PreviewEnd } from '$lib/components/player/preview-end';
import type { PieceGate } from '$lib/piece/gate';
import { type PieceProgress, resumeSeconds } from '$lib/piece/piece-page';
import { formatDuration, formatPriceSaid } from '$lib/utils/format';
import type { PlanPaywall } from '$lib/utils/plan-label';
import * as m from '$paraglide/messages';
import { farOf } from '../say';

export type PieceKind = 'video' | 'audio' | 'written';

/** Something to press: what it does here, or where it goes. */
export type Way = { words: string; act: Act } | { words: string; href: string };
export type Act =
  | 'play'
  | 'read'
  /** From its start again: what plays, or a read. */
  | 'again'
  | 'buy'
  /** Joining follows the space, which is what opens a piece for followers. */
  | 'join'
  | 'retry'
  /** To their card's own page. */
  | 'card';

export interface Step {
  main: Way | null;
  second: Way | null;
  /** Null while what it says is still on its way. */
  line: string | null;
}

/** How it comes to be theirs, for the line under a piece they have not begun. */
export type Had = 'free' | 'bought' | 'membership' | 'portal' | 'open';

export interface StepFacts {
  kind: PieceKind;
  gate: PieceGate;
  had: Had;
  /** It is open, and there is something to play or to read. */
  holds: 'something' | 'nothing' | 'unread';
  place: PieceProgress | null;
  /** Its length in seconds, where it is known. */
  length: number | null;
  /** When they finished it ("3 days ago"), where that is known. */
  finished: string | null;
  signedIn: boolean;
  paywall: PlanPaywall;
  /** What the cheapest plan that has it costs a month, in pence. */
  planCents: number | null;
  /** What that plan opens beside it, "five other pieces and two portals": when all of it was counted. */
  planRest: string | null;
  /** The portal it opens in. Undefined while it is not known. */
  portal: { title: string; href: string } | null | undefined;
  /** What would be good after it. */
  next: { title: string; href: string } | null;
  to: {
    pricing: string;
    register: string;
    signIn: string;
    support: string;
  };
}

const say = (
  line: string | null,
  main: Way | null = null,
  second: Way | null = null
): Step => ({ main, second, line });

export function stepOf(facts: StepFacts): Step {
  const { gate, to } = facts;
  const signIn = facts.signedIn
    ? null
    : { words: m.drawn_step_sign_in(), href: to.signIn };
  const write = { words: m.drawn_step_write(), href: to.support };

  switch (gate.kind) {
    case 'open':
      return open(facts);
    case 'signIn':
      // A stream is signed for a person, so a free film waits for one.
      return say(
        m.drawn_step_free_line(),
        { words: m.drawn_pick_join(), href: to.register },
        signIn
      );
    case 'followers':
      return say(
        m.drawn_step_free_line(),
        facts.signedIn
          ? { words: m.drawn_pick_join(), act: 'join' }
          : { words: m.drawn_pick_join(), href: to.register },
        signIn
      );
    case 'checkFailed':
      return say(m.drawn_step_unread(), {
        words: m.drawn_step_retry(),
        act: 'retry',
      });
    case 'paused':
      return say(
        gate.by === 'purchase_dispute'
          ? m.access_paused_dispute_purchase()
          : m.access_paused_dispute_subscription(),
        null,
        write
      );
    case 'lost':
      switch (gate.by) {
        case 'subscription_deleted':
          return say(m.drawn_step_ended(), {
            words: m.drawn_step_come_back(),
            href: to.pricing,
          });
        case 'payment_failed':
          // They have a plan that is not paid for. Your membership knows no
          // plan that opens nothing, and would sell them another.
          return say(m.drawn_step_unpaid(), {
            words: m.membership_change_card(),
            act: 'card',
          });
        case 'refund':
          return say(m.drawn_step_refunded(), null, write);
        case 'admin_revoke':
          return say(m.drawn_step_taken(), null, write);
      }
      break;
    case 'team':
      return say(m.drawn_step_team());
    case 'portalOnly': {
      const { portal } = facts;
      if (portal === undefined) return say(null);
      return portal
        ? say(m.drawn_step_only_in({ title: portal.title }), {
            words: m.drawn_step_into({ title: portal.title }),
            href: portal.href,
          })
        : say(m.drawn_step_only_in_one());
    }
    case 'closed':
      return say(m.drawn_step_closed());
    case 'plan':
      return withPlan(facts, gate.buyCents, signIn);
    case 'buy':
      return say(m.drawn_step_keep_line(), keep(facts, gate.cents), signIn);
    case 'locked':
      return say(m.drawn_step_locked(), null, signIn);
  }
  return gate satisfies never;
}

/** Buying it. A stranger joins first: what they buy is kept for a person. */
function keep({ signedIn, to }: StepFacts, cents: number): Way {
  const words = m.drawn_pick_keep({ price: formatPriceSaid(cents) });
  return signedIn ? { words, act: 'buy' } : { words, href: to.register };
}

function withPlan(
  facts: StepFacts,
  buyCents: number | null,
  /** Somebody with a plan may only be signed out. */
  signIn: Way | null
): Step {
  const { paywall, planCents, to } = facts;
  const second: Way | null =
    buyCents === null
      ? signIn
      : {
          ...keep(facts, buyCents),
          words: m.drawn_step_or_keep({ price: formatPriceSaid(buyCents) }),
        };
  const see = { words: m.drawn_step_plans(), href: to.pricing };
  switch (paywall.kind) {
    case 'subscribe':
      return say(
        facts.planRest === null
          ? m.drawn_step_join_line({ plans: paywall.plans })
          : facts.planRest
            ? m.drawn_step_opens({
                plans: paywall.plans,
                rest: facts.planRest,
              })
            : m.drawn_step_opens_only({ plans: paywall.plans }),
        planCents === null
          ? { words: m.drawn_pick_member(), href: to.pricing }
          : {
              words: m.drawn_step_join({ price: formatPriceSaid(planCents) }),
              href: to.pricing,
            },
        second
      );
    case 'upgrade':
    case 'change':
      return say(
        m.drawn_step_plan_line({
          plans: paywall.plans,
          current: paywall.currentPlan,
        }),
        see,
        second
      );
    case 'moving':
      return say(
        m.drawn_step_moving({
          date: dayOf(paywall.date),
          plan: paywall.targetPlan,
        }),
        paywall.upgradePlans
          ? {
              words: m.drawn_step_sooner({ plans: paywall.upgradePlans }),
              href: to.pricing,
            }
          : null,
        second
      );
    case 'loading':
      return say(
        null,
        paywall.member
          ? see
          : { words: m.drawn_pick_member(), href: to.pricing },
        second
      );
    // The plans could not be read, or none is named: the way to them is.
    default:
      return say(
        '',
        paywall.kind === 'unnamed' && paywall.member
          ? see
          : { words: m.drawn_pick_member(), href: to.pricing },
        second
      );
  }
}

/**
 * What it takes, as a few large words where the page asks once more at its
 * end, and as its card says it. Null where nothing is on offer there: it is
 * open, it was taken away, or it is not known.
 */
export function takesSaid(
  gate: PieceGate,
  paywall: PlanPaywall
): string | null {
  switch (gate.kind) {
    case 'signIn':
    case 'followers':
      return m.drawn_how_join();
    case 'buy':
      return m.drawn_how_keep({ price: formatPriceSaid(gate.cents) });
    case 'plan': {
      const member =
        'member' in paywall ? paywall.member : 'currentPlan' in paywall;
      if (member) return m.drawn_how_other_plan();
      return gate.buyCents === null
        ? m.drawn_how_member()
        : m.drawn_how_either({ price: formatPriceSaid(gate.buyCents) });
    }
    default:
      return null;
  }
}

const dayOf = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(
    new Date(iso)
  );

function open(facts: StepFacts): Step {
  const { kind, holds, place, length, next } = facts;
  const read = kind === 'written';
  if (holds === 'unread') {
    return say(
      kind === 'video'
        ? m.drawn_inside_failed_film()
        : kind === 'audio'
          ? m.drawn_inside_failed_recording()
          : m.drawn_inside_failed_read(),
      { words: m.drawn_step_retry(), act: 'retry' }
    );
  }
  if (holds === 'nothing') {
    return say(
      kind === 'video'
        ? m.drawn_inside_not_ready_film()
        : kind === 'audio'
          ? m.drawn_inside_not_ready_recording()
          : m.drawn_inside_no_words()
    );
  }

  const act = read ? 'read' : 'play';
  const again: Way = { words: m.drawn_step_start_again(), act: 'again' };
  const at = resumeSeconds(place);
  if (at !== null && place) {
    return say(
      `${farOf(place, length).left}.`,
      {
        words: read
          ? m.drawn_step_read_on()
          : m.drawn_step_carry({ time: formatDuration(at) }),
        act,
      },
      again
    );
  }
  if (place?.completed) {
    return say(
      facts.finished
        ? m.drawn_step_finished({ when: facts.finished })
        : m.drawn_step_finished_once(),
      {
        words: read ? m.drawn_step_read_again() : m.drawn_step_play_again(),
        act: 'again',
      },
      next && {
        words: m.drawn_step_next({ title: next.title }),
        href: next.href,
      }
    );
  }
  return say(HAD[facts.had](), {
    words: read ? m.drawn_step_read() : m.drawn_step_play(),
    act,
  });
}

const HAD: Record<Had, () => string> = {
  free: m.drawn_step_free,
  bought: m.drawn_step_yours,
  membership: m.drawn_step_membership,
  portal: m.drawn_step_portal,
  open: m.drawn_step_open,
};

/** The end of a preview: the same step, as the preview's player takes it. */
export function endOf(
  { main, second, line }: Step,
  signIn: string
): PreviewEnd {
  const action = (): PreviewEnd['action'] => {
    if (!main) return { kind: 'none' };
    if ('href' in main) {
      return { kind: 'link', href: main.href, label: main.words };
    }
    if (main.act === 'buy') return { kind: 'buy', label: main.words };
    return main.act === 'join' ? { kind: 'follow' } : { kind: 'none' };
  };
  return {
    line,
    action: action(),
    signIn:
      second && 'href' in second && second.href === signIn
        ? { href: signIn, label: m.auth_signin_link() }
        : null,
  };
}
