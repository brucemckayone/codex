/**
 * What stands between this person and this piece, as one answer. A page asks
 * once and writes its own words for each case, so the lock, what is offered
 * under it, the text's own lock and the end of a preview cannot disagree.
 *
 * It is worked out from what the server said (`hasAccess`, or that it could
 * not say) and from what the piece is. It never decides access: only why
 * there is none, and what would open it.
 */
import { canBeSold } from '@codex/constants';
import type {
  AccessRevocationReason,
  ContentHeld,
} from '$lib/server/content-detail';
import {
  describePlanPaywall,
  type PendingPlan,
  type PlanListStatus,
  type PlanOption,
  type PlanPaywall,
  type ViewerPlan,
} from '$lib/utils/plan-label';

export type PieceGate =
  | StandingGate
  /**
   * They had it, and lost it. Never a price: what puts it right is their own
   * payment, their own plan, or somebody to ask. `under` is what anybody else
   * would be told, for a page that says why they lost it somewhere apart.
   */
  | {
      kind: 'lost';
      by: Exclude<AccessRevocationReason, Dispute>;
      under: StandingGate;
    };

type Dispute = 'purchase_dispute' | 'subscription_dispute';

type StandingGate =
  /** Nothing does. What it holds may still not be ready to play. */
  | { kind: 'open' }
  /** It is free, and a film or a recording plays only for somebody signed in. */
  | { kind: 'signIn' }
  /** A payment is being looked into. Nothing is for sale until that is settled. */
  | { kind: 'paused'; by: Dispute }
  /** Nobody could say. Never a price: they may have it already. */
  | { kind: 'checkFailed' }
  | { kind: 'team' }
  /** It opens inside its portal and nowhere else. A price of its own opens nothing. */
  | { kind: 'portalOnly'; priced: boolean }
  | { kind: 'followers' }
  /** It takes a plan, and no plan anybody can join includes it. */
  | { kind: 'closed' }
  /** A plan opens it. So does buying it, where there is a price. */
  | { kind: 'plan'; buyCents: number | null }
  | { kind: 'buy'; cents: number }
  /** Refused, and no reason was given. */
  | { kind: 'locked' };

/** What the gate reads of the piece itself. */
export type GatedPiece = Parameters<typeof canBeSold>[0] & {
  contentType: string;
  includedInTierIds?: string[] | null;
  mediaItem?: unknown;
};

export interface GateFacts {
  content: GatedPiece;
  /** The server's answer. */
  hasAccess: boolean;
  /** It could not answer (the line, a 5xx). */
  accessCheckFailed: boolean;
  /** They had it: why they do not now. */
  revocationReason: AccessRevocationReason | null;
  /** Off sale, and theirs still. */
  withdrawnHeld: ContentHeld | null;
  isAuthenticated: boolean;
  /** It is behind a plan, whether or not they have one that includes it. */
  requiresSubscription: boolean;
  subscriptionCoversContent: boolean;
  /** From {@link piecePaywall}. */
  paywall: PlanPaywall;
}

/** The space's plans, and where this person stands among them. */
export interface PiecePlans {
  tiers: readonly PlanOption[];
  status: PlanListStatus;
  currentPlan: ViewerPlan | null;
  currentPeriodEnd: string | null;
  /**
   * Where a waiting move to a cheaper plan goes (Codex-2hxff.16): the paywall
   * says when a piece in it opens.
   */
  pendingPlan?: PendingPlan | null;
}

/**
 * Which plans include the piece, named and priced. A row that did not carry
 * its plans (an older content-api) names none and is never called closed.
 */
export const piecePaywall = (
  content: Pick<GatedPiece, 'includedInTierIds'>,
  plans: PiecePlans,
  hasSubscription: boolean
): PlanPaywall =>
  describePlanPaywall({
    includedInTierIds: content.includedInTierIds ?? null,
    tiers: plans.tiers,
    tiersStatus: plans.status,
    currentPlan: hasSubscription ? plans.currentPlan : null,
    currentPeriodEnd: plans.currentPeriodEnd,
    pendingPlan: hasSubscription ? (plans.pendingPlan ?? null) : null,
  });

/**
 * Buying it would open it (Codex-2hxff.14). A price alone is not enough:
 * portal-only, team-only and followers-only pieces ignore a purchase. Nor is
 * a piece taken off sale for sale (Codex-ov2ii), even when a later answer
 * comes back as no.
 */
const isForSale = (facts: Pick<GateFacts, 'content' | 'withdrawnHeld'>) =>
  !facts.withdrawnHeld && canBeSold(facts.content);

export function pieceGate(facts: GateFacts): PieceGate {
  const gate = standingGate(facts);
  const by = facts.revocationReason;
  return by && !isDispute(by) && !facts.hasAccess && gate.kind !== 'checkFailed'
    ? { kind: 'lost', by, under: gate }
    : gate;
}

const isDispute = (reason: AccessRevocationReason): reason is Dispute =>
  reason === 'purchase_dispute' || reason === 'subscription_dispute';

function standingGate(facts: GateFacts): StandingGate {
  const { content } = facts;
  const cents = content.priceCents ?? 0;
  const stranger = !facts.isAuthenticated;

  if (facts.hasAccess) {
    // The words of a free piece are anybody's. Its film or recording is not:
    // a stream is signed for a person.
    const plays = content.contentType !== 'written' && !!content.mediaItem;
    return cents <= 0 && stranger && plays
      ? { kind: 'signIn' }
      : { kind: 'open' };
  }

  if (facts.revocationReason && isDispute(facts.revocationReason)) {
    return { kind: 'paused', by: facts.revocationReason };
  }
  if (facts.accessCheckFailed) return { kind: 'checkFailed' };
  if (content.isTeamOnly) return { kind: 'team' };
  if (content.courseOnly) return { kind: 'portalOnly', priced: cents > 0 };
  if (content.isFollowerGated) return { kind: 'followers' };

  const buyCents = isForSale(facts) ? cents : null;
  if (facts.requiresSubscription && facts.paywall.kind !== 'closed') {
    // A plan that includes it and still a no: nothing here would open it.
    if (!facts.subscriptionCoversContent) return { kind: 'plan', buyCents };
    return { kind: 'locked' };
  }
  if (buyCents !== null) return { kind: 'buy', cents: buyCents };
  if (facts.requiresSubscription) return { kind: 'closed' };
  return cents <= 0 && stranger ? { kind: 'signIn' } : { kind: 'locked' };
}
