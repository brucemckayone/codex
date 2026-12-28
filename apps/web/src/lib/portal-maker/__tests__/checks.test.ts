/** What is said before a publish: what is missing, what is there, and what is worth a look. */
import type {
  OpenPortal,
  PortalDoc,
  PortalNeed,
  PortalPieceNamed,
} from '@codex/shared-types';
import { describe, expect, it } from 'vitest';
import { blankPortal } from '../blank';
import { hasAlready, missingOf, worthALook } from '../checks';
import { freshStage } from '../path';

const piece = (
  title: string,
  over: Partial<PortalPieceNamed> = {}
): PortalPieceNamed => ({
  title,
  kind: 'audio',
  minutes: 4,
  picture: null,
  published: true,
  leavesLibrary: false,
  portalsOnly: false,
  gone: false,
  left: false,
  ...over,
});
const stage = (id: string, name: string, ...pieces: string[]) => ({
  ...freshStage(name),
  id,
  practices: pieces.map((content) => ({ content, tryIt: false })),
});
const doc = (over: Partial<PortalDoc> = {}): PortalDoc => ({
  ...blankPortal('Ash'),
  ...over,
});
const member = (hidden: boolean) => ({
  id: 't1',
  name: 'Circle',
  monthly: 1500,
  yearly: 15000,
  hidden,
});

describe('what stands in the way', () => {
  const around = {
    pieces: { a: piece('Breath') },
    memberships: [],
    plan: {
      now: { monthly: null, yearly: null },
      last: null,
      payers: { monthly: 0, yearly: 0 },
      ready: true,
    },
    payoutsOf: { you: true as const },
    spacePayoutsOf: { you: true as const },
  };

  it('is said with where it is put right', () => {
    expect(missingOf('practice', doc(), around)).toMatchObject({
      step: 'path',
      act: 'Add a stage',
    });
    expect(
      missingOf('practice', doc({ stages: [stage('s1', 'I')] }), around)
    ).toMatchObject({ act: 'Add a practice' });
    expect(missingOf('page:line', doc(), around)).toMatchObject({
      step: 'page',
    });
  });

  it('of a monthly price that can’t be changed yet: says the one people pay, and puts it back', () => {
    const price = { once: 4900, monthly: 1900, yearly: 19000, memberships: [] };
    const draft = doc({ price: { ...price } });
    const now = { monthly: 1200, yearly: 12000 };
    const payers = { monthly: 3, yearly: 0 };
    const changed = missingOf('plan', draft, {
      ...around,
      plan: { ...around.plan, now, payers },
    });
    expect(changed).toMatchObject({
      key: 'plan',
      text: '3 people pay £12 a month. While they do, that price can’t be changed.',
      act: 'Put it back',
      step: 'price',
    });
    changed.mend?.(draft);
    expect(draft.price).toEqual({ ...price, monthly: 1200, yearly: 12000 });
    const fresh = missingOf('plan', draft, {
      ...around,
      plan: { ...around.plan, ready: false },
    });
    expect(fresh).toMatchObject({
      text: 'It can’t be sold by the month from here yet.',
      act: 'Take that price off',
    });
    fresh.mend?.(draft);
    expect(draft.price).toEqual({ ...price, monthly: null, yearly: null });
  });

  it('names what was deleted, and the stage it is in', () => {
    const portal = doc({ film: 'f', stages: [stage('s1', 'I', 'a')] });
    expect(missingOf('gone:a', portal, around)).toEqual({
      key: 'gone:a',
      text: '“Breath” was deleted.',
      step: 'path',
      act: 'See where',
      stage: 's1',
    });
    expect(missingOf('gone:f', portal, around)).toMatchObject({
      text: 'The film it opens with was deleted.',
      step: 'about',
    });
  });

  it('of a practice whose creator isn’t on the team any more: by its title, and where', () => {
    const portal = doc({ stages: [stage('s1', 'I'), stage('s2', 'II', 'a')] });
    expect(missingOf('left:a', portal, around)).toEqual({
      key: 'left:a',
      text: 'Whoever made “Breath” isn’t on this space’s team any more, so it can’t go on sale here. Take it out, or put another in its place.',
      step: 'path',
      act: 'See where',
      stage: 's2',
    });
    // Nor is it offered to be published, which would put nothing right.
    const left = { a: piece('Breath', { published: false, left: true }) };
    expect(
      worthALook(portal, { pieces: left }, false).map(({ key }) => key)
    ).toEqual(['empty:s1']);
  });

  it('says it in so many words when the only way in is one nobody new can buy', () => {
    const portal = doc({
      price: { once: null, monthly: null, yearly: null, memberships: ['t1'] },
    });
    const said = (hidden: boolean) =>
      missingOf('way_in', portal, { ...around, memberships: [member(hidden)] })
        .text;
    expect(said(true)).toBe(
      'The only way in is Circle, which isn’t sold to anybody new. Nobody new can get in.'
    );
    expect(said(false)).toBe(
      'There is no way in yet: a price, or a membership.'
    );
  });

  it('of payouts: says whose, and only leads there who can set them up', () => {
    const said = (payoutsOf: OpenPortal['payoutsOf']) =>
      missingOf('payouts', doc(), { ...around, payoutsOf });
    expect(said({ you: true })).toEqual({
      key: 'payouts',
      text: 'Your payouts aren’t set up, so nobody can pay you.',
      step: 'price',
      act: 'Set them up',
    });
    expect(said({ you: false, name: 'Ana' })).toEqual({
      key: 'payouts',
      text: 'Ana’s payouts aren’t set up, so nobody can pay for this portal. Only Ana can set them up.',
    });
    expect(said({ you: false, name: null })).toEqual({
      key: 'payouts',
      text: 'The payouts of whoever made this portal aren’t set up, so nobody can pay for it. Only they can set them up.',
    });
  });
});

describe('what no price puts right', () => {
  const around = {
    pieces: {},
    memberships: [],
    plan: {
      now: { monthly: null, yearly: null },
      last: null,
      payers: { monthly: 0, yearly: 0 },
      ready: true,
    },
    payoutsOf: { you: true as const },
    spacePayoutsOf: { you: true as const },
  };

  it('is somebody at the checkout: it says when to try again', () => {
    expect(missingOf('plan_checkout', doc(), around)).toEqual({
      key: 'plan_checkout',
      text: 'Somebody is at the checkout with the old price right now. Try again in an hour. If it happens again, publish it without a monthly price, and set the new one an hour later.',
    });
  });

  it('is a maker who isn’t on the team: by name where there is one, with nothing to press', () => {
    const said = (payoutsOf: OpenPortal['payoutsOf']) =>
      missingOf('maker_left', doc(), { ...around, payoutsOf });
    expect(said({ you: false, name: 'Ana' })).toEqual({
      key: 'maker_left',
      text: 'Ana made this portal and isn’t on this space’s team any more. What people pay would go to Ana, so it can’t be put on sale.',
    });
    expect(said({ you: false, name: null }).text).toBe(
      'Whoever made this portal isn’t on this space’s team any more. What people pay would go to them, so it can’t be put on sale.'
    );
  });

  it('is the space’s payouts: its owner sets them up, anybody else takes the price off', () => {
    const said = (spacePayoutsOf: OpenPortal['spacePayoutsOf']) =>
      missingOf('payouts_space', doc(), { ...around, spacePayoutsOf });
    expect(said({ you: true })).toEqual({
      key: 'payouts_space',
      text: 'The space’s payouts aren’t set up. A monthly or yearly price needs them.',
      step: 'price',
      act: 'Set them up',
    });
    const theirs = said({ you: false, name: 'Bo' });
    expect(theirs).toMatchObject({
      text: 'Bo owns this space, and its payouts aren’t set up. A monthly or yearly price needs them. Only Bo can set them up.',
      act: 'Take that price off',
    });
    const priced = doc({
      price: { once: 4900, monthly: 900, yearly: 9000, memberships: ['t'] },
    });
    theirs.mend?.(priced);
    expect(priced.price).toEqual({
      once: 4900,
      monthly: null,
      yearly: null,
      memberships: ['t'],
    });
    expect(said({ you: false, name: null }).text).toBe(
      'The owner of this space hasn’t set up its payouts. A monthly or yearly price needs them. Only they can set them up.'
    );
  });
});

describe('what is there already', () => {
  it('ticks no price that is held, and no payouts beside others that are missing', () => {
    const portal = doc({
      price: { once: 4900, monthly: 900, yearly: 9000, memberships: [] },
    });
    const [PRICES, PAYOUTS] = ['Its prices are right', 'Payouts are set up'];
    const ticks = (need: PortalNeed) => {
      const said = hasAlready([need], portal);
      return [said.includes(PRICES), said.includes(PAYOUTS)];
    };
    expect(ticks('name')).toEqual([true, true]);
    expect(ticks('plan')).toEqual([false, true]);
    expect(ticks('payouts_space')).toEqual([true, false]);
    expect(ticks('maker_left')).toEqual([true, false]);
  });

  it('is ticked, and says nothing of prices where there are none', () => {
    expect(hasAlready(['practice'], doc())).toEqual([
      'It has a name',
      'There is a way in',
    ]);
    expect(
      hasAlready(
        ['payouts'],
        doc({
          price: { once: 4900, monthly: null, yearly: null, memberships: [] },
        })
      )
    ).toEqual([
      'It has a name',
      'Somebody can open a practice in it',
      'There is a way in',
      'Its prices are right',
    ]);
  });
});

describe('what is worth a look', () => {
  const look = (
    portal: PortalDoc,
    pieces: Record<string, PortalPieceNamed> = {},
    today = false
  ) => worthALook(portal, { pieces }, today);

  it('is an empty stage, a practice nobody can open, and one that leaves the library', () => {
    const portal = doc({
      stages: [stage('s1', 'Arrive', 'a', 'b', 'c', 'd'), stage('s2', '')],
    });
    const pieces = {
      a: piece('Breath'),
      b: piece('Bone', { published: false }),
      c: piece('Salt', { leavesLibrary: true }),
      d: piece('Lost', { gone: true, published: false }),
    };
    expect(look(portal, pieces)).toEqual([
      {
        key: 'unpublished:b',
        text: '“Bone” in Arrive isn’t published, so nobody inside can open it.',
        act: 'Publish it',
        piece: 'b',
      },
      {
        key: 'leaves:c',
        text: '“Salt” is free in your library now. Once it is in this portal, only the portal opens it.',
        act: 'Look at it',
        step: 'path',
        stage: 's1',
      },
      {
        key: 'empty:s2',
        text: 'Stage II has nothing in it. Buyers would open an empty stage.',
        act: 'Add a practice',
        step: 'path',
        stage: 's2',
      },
    ]);
  });

  it('is our own sentences where the page shows them, and nowhere else', () => {
    const portal = doc({ line: 'Ours.', forYou: 'Theirs', ours: ['Ours.'] });
    expect(look(portal, {}, true).map(({ text }) => text)).toEqual([
      'One of our own sentences still stands on the page. You find it under The page.',
    ]);
    expect(look(portal)).toEqual([]);
  });

  it('is a number in their words that isn’t right any more, and one press mends it', () => {
    const portal = doc({
      line: 'Four practices, and one practice a day.',
      needs: '3 stages in 40 days',
      stages: [stage('s1', 'I', 'a', 'b', 'c'), stage('s2', 'II', 'd', 'e')],
    });
    const pieces = Object.fromEntries(
      [...'abcde'].map((id) => [id, piece(id)])
    );
    const checks = look(portal, pieces);
    expect(checks.map(({ text, act }) => [text, act])).toEqual([
      [
        'Your words say “Four practices”, and there are now 5.',
        'Change it to five',
      ],
      ['Your words say “3 stages”, and there are now 2.', 'Change it to 2'],
    ]);
    for (const { mend } of checks) mend?.(portal);
    expect(portal.line).toBe('Five practices, and one practice a day.');
    expect(portal.needs).toBe('2 stages in 40 days');
    expect(look(portal, pieces)).toEqual([]);
    // Written anew since it was said: it isn't touched.
    portal.line = 'Something else';
    checks[0]?.mend?.(portal);
    expect(portal.line).toBe('Something else');
  });
});
