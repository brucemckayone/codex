/**
 * What of a published portal anybody may have. Every text here is a word of its
 * own, so each can be looked for in the whole answer: what a page doesn't show
 * must not be in it, for the answer can be read without the page.
 */
import type { PortalDoc, PortalPart } from '@codex/shared-types';
import { DEFAULT_PORTAL_PAGE } from '@codex/validation/pure';
import { describe, expect, it } from 'vitest';
import { asSeen } from '../../portal-maker/visitor';
import { docOf, stageOf } from '../helpers/portal-maker';

const TIER = '66666666-6666-4666-8666-666666666666';
const key = (name: string) => ({ key: name, w: 1, h: 1 });

const written = (over: Partial<PortalDoc> = {}): PortalDoc =>
  docOf({
    title: 'aTitle',
    line: 'aLine',
    forYou: 'aForYou',
    after: ['anAfter'],
    needs: 'aNeed',
    guide: {
      name: 'aGuide',
      role: 'aRole',
      words: 'aWord',
      picture: key('aFace'),
    },
    voices: [{ text: 'aVoice', by: 'aName' }],
    faq: [{ question: 'aQuestion', answer: 'anAnswer' }],
    choices: {
      today: {
        over: 'anOver',
        signs: ['aSign'],
        before: ['aBefore'],
        nowTitle: 'aNow',
        afterTitle: 'aThen',
        feels: [{ title: 'aFeel', line: 'aFeeling' }],
        reel: 'aReel',
        story: 'aStory',
        credentials: ['aCredential'],
        priceTitle: 'aPriceTitle',
      },
      touch: { hand: key('aHand') },
      // Whichever that is: nobody chose it.
      [DEFAULT_PORTAL_PAGE]: { world: 'aWorld' },
    },
    cover: { ...key('aCover'), drawn: null },
    firstPicture: key('aFirst'),
    film: 'aFilm',
    stages: [stageOf('aStage', ['aPiece'], { about: 'anAbout' })],
    price: { once: 900, monthly: null, yearly: null, memberships: [TIER] },
    payWords: {
      ways: {
        purchase: { name: 'aWay', line: '', points: [] },
        'subscription-monthly': { name: 'aMonth', line: '', points: [] },
        'subscription-annual': { name: 'aYear', line: '', points: [] },
        [`tier:${TIER}`]: { name: 'aTier', line: '', points: [] },
        'tier:other': { name: 'anotherTier', line: '', points: [] },
      },
      best: 'subscription-monthly',
      note: 'aNote',
    },
    oldWords: [{ part: 'text', title: false, text: 'anOldWord' }],
    ...over,
  });

const WORDS = [
  ...new Set(
    JSON.stringify(written()).match(/\b(?:an?[A-Z]\w*|anotherTier)\b/g)
  ),
];
/** Which of its words are not in what a visitor is given. */
const without = (over: Partial<PortalDoc>, draws = false) => {
  const seen = JSON.stringify(asSeen(written(over), draws));
  return WORDS.filter((word) => !new RegExp(`\\b${word}\\b`).test(seen)).sort();
};

/** What today's page has no place for (`shows` in `PORTAL_PAGES`). */
const DRAWN_ONLY = ['aFace', 'aNeed'];
/** Never: what comes another way, what is its creator's, and what isn't sold. */
const NEVER = [
  'aFilm',
  'aMonth',
  'aPiece',
  'aStage',
  'aYear',
  'anAbout',
  'anOldWord',
  'anotherTier',
];
const TODAYS = [
  'aBefore',
  'aCredential',
  'aFeel',
  'aFeeling',
  'aFirst',
  'aNow',
  'aPriceTitle',
  'aReel',
  'aSign',
  'aStory',
  'aThen',
  'anOver',
];

it('is every word that its page shows, and no other', () => {
  expect(WORDS).toHaveLength(39);
  expect(without({})).toEqual(
    [...NEVER, ...DRAWN_ONLY, 'aHand', 'aWorld'].sort()
  );
  // A page that is chosen counts only where the space draws its own.
  expect(without({ page: 'touch' })).toEqual(without({}));
  expect(without({ page: 'touch' }, true)).toEqual(
    [...NEVER, ...TODAYS, 'aWorld'].sort()
  );
  // None chosen is the first there is.
  expect(without({}, true)).toEqual([...NEVER, ...TODAYS, 'aHand'].sort());
});

describe('a part that was left off', () => {
  const left = (over: Partial<PortalDoc>, draws = false) =>
    without(over, draws).filter((word) => !without({}, draws).includes(word));

  it.each<[PortalPart, string[], string[]]>([
    // What will be different has a switch of its own on today's page.
    ['why', ['aForYou', 'aSign'], ['aForYou', 'aNeed', 'anAfter']],
    [
      'guide',
      ['aCredential', 'aGuide', 'aRole', 'aStory', 'aWord'],
      ['aFace', 'aGuide', 'aRole', 'aWord'],
    ],
    ['voices', ['aName', 'aVoice'], ['aName', 'aVoice']],
    ['faq', ['aQuestion', 'anAnswer'], ['aQuestion', 'anAnswer']],
  ])('%s takes its words with it', (part, today, drawn) => {
    expect(left({ off: [part] })).toEqual(today);
    expect(left({ off: [part] }, true)).toEqual(drawn);
  });

  it.each<[string, string[]]>([
    ['turn', ['aBefore', 'aNow', 'aThen', 'anAfter']],
    ['feel', ['aFeel', 'aFeeling']],
    ['reelOn', ['aReel']],
  ])('by today’s own switch %s as well', (name, words) => {
    const { choices } = written();
    const off = {
      choices: { ...choices, today: { ...choices.today, [name]: false } },
    };
    expect(left(off)).toEqual(words);
    // It says nothing on a page that doesn't ask it.
    expect(left(off, true)).toEqual([]);
  });
});

it('says which way is best only where that way is sold', () => {
  const best = (way: string) =>
    asSeen(written({ payWords: { ...written().payWords, best: way } }), false)
      .payWords.best;
  expect(best('subscription-monthly')).toBeNull();
  expect(best('purchase')).toBe('purchase');
  expect(best(`tier:${TIER}`)).toBe(`tier:${TIER}`);
});
