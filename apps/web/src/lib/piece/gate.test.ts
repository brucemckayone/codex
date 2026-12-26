/** Why a piece is shut, and what would open it: one answer, in the server's order. */
import { describe, expect, it } from 'vitest';
import { type Person, PIECES, PLANS, ROWS } from './__fixtures__/gate-table';
import {
  type GatedPiece,
  type PieceGate,
  type PiecePlans,
  pieceGate,
  piecePaywall,
} from './gate';

const piece = (over: Partial<GatedPiece>): GatedPiece => ({
  organizationId: 'org',
  contentType: 'video',
  mediaItem: { id: 'film' },
  priceCents: null,
  isPurchasable: false,
  courseOnly: false,
  isTeamOnly: false,
  isFollowerGated: false,
  isTierGated: false,
  includedInTierIds: [],
  ...over,
});

function ask(
  over: Partial<GatedPiece>,
  { facts = {}, hasSubscription = false }: Partial<Person> = {},
  plans: PiecePlans = PLANS
): PieceGate {
  const content = piece(over);
  return pieceGate({
    content,
    hasAccess: false,
    accessCheckFailed: false,
    revocationReason: null,
    withdrawnHeld: null,
    isAuthenticated: true,
    requiresSubscription: content.isTierGated,
    subscriptionCoversContent: false,
    paywall: piecePaywall(content, plans, hasSubscription),
    ...facts,
  });
}

const word = (gate: PieceGate) =>
  gate.kind === 'plan' && gate.buyCents !== null ? 'plan+buy' : gate.kind;

describe('every piece, against everybody', () => {
  it.each(ROWS)('$piece, $who: $said', ({ piece, person, said, under }) => {
    const gate = ask(PIECES[piece], person);
    expect(word(gate)).toBe(said);
    expect(gate.kind === 'lost' ? word(gate.under) : null).toBe(under);
  });
});

describe('what each answer carries', () => {
  it('the price, where buying it would open it', () => {
    expect(ask(PIECES['priced film'])).toEqual({ kind: 'buy', cents: 900 });
    expect(ask(PIECES['plan film, priced'])).toEqual({
      kind: 'plan',
      buyCents: 900,
    });
    expect(ask(PIECES['plan film'])).toEqual({ kind: 'plan', buyCents: null });
  });

  it('whether what opens only in its portal has a price of its own', () => {
    expect(ask(PIECES['portal film'])).toMatchObject({ priced: false });
    expect(ask(PIECES['portal film, priced'])).toMatchObject({ priced: true });
  });

  it('which payment is being looked into', () => {
    for (const by of ['purchase_dispute', 'subscription_dispute'] as const) {
      expect(ask({}, { facts: { revocationReason: by } })).toEqual({
        kind: 'paused',
        by,
      });
    }
  });

  it('why they lost it', () => {
    for (const by of [
      'subscription_deleted',
      'payment_failed',
      'refund',
      'admin_revoke',
    ] as const) {
      expect(
        ask(PIECES['priced film'], { facts: { revocationReason: by } })
      ).toEqual({ kind: 'lost', by, under: { kind: 'buy', cents: 900 } });
    }
  });
});

describe('an answer that is not in yet', () => {
  it('never calls a piece closed while its plans are on their way, nor when they failed', () => {
    for (const status of ['loading', 'failed'] as const) {
      expect(
        ask(PIECES['plan film'], {}, { ...PLANS, tiers: [], status }).kind
      ).toBe('plan');
    }
  });

  it('never calls a piece closed because its row did not carry its plans', () => {
    expect(ask({ isTierGated: true, includedInTierIds: null }).kind).toBe(
      'plan'
    );
  });

  it('says a dispute before a check that failed, and that before anything lost', () => {
    const accessCheckFailed = true;
    expect(
      ask({}, { facts: { accessCheckFailed, revocationReason: 'refund' } }).kind
    ).toBe('checkFailed');
    expect(
      ask(
        {},
        { facts: { accessCheckFailed, revocationReason: 'purchase_dispute' } }
      ).kind
    ).toBe('paused');
  });
});
