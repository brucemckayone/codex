/** What counts as a change since a portal was last published, and what doesn't. */
import type { PortalDoc } from '@codex/shared-types';
import { DEFAULT_PORTAL_PAGE } from '@codex/validation/pure';
import { describe, expect, it } from 'vitest';
import { blankPortal } from '../blank';
import { changesOf } from '../changes';

const page = (doc: PortalDoc) => doc.page ?? DEFAULT_PORTAL_PAGE;
const stage = (id: string, ...pieces: string[]) => ({
  id,
  name: id,
  gloss: '',
  about: '',
  picture: null,
  practices: pieces.map((content) => ({ content, tryIt: false })),
});
const LIVE: PortalDoc = {
  ...blankPortal('Quiet water'),
  stages: [stage('s1', 'a', 'b'), stage('s2', 'c')],
  price: { once: 4900, monthly: null, yearly: null, memberships: ['t1', 't2'] },
  choices: { [DEFAULT_PORTAL_PAGE]: { mood: 'dusk' }, touch: { wall: true } },
};
/** What each edit of a copy of it is told as. */
const told = (change: (doc: PortalDoc) => void) => {
  const draft = structuredClone(LIVE);
  change(draft);
  return changesOf(LIVE, draft, page).map(
    ({ step, what }) => `${step} ${what}`
  );
};

describe('nothing changed', () => {
  it('when it is the same, in whatever order the database gives it back', () => {
    expect(told(() => {})).toEqual([]);
    expect(
      told((d) => {
        d.guide = { picture: null, words: '', role: '', name: '' };
        d.price.memberships.reverse();
      })
    ).toEqual([]);
  });

  it('for a portal that was never live', () => {
    expect(changesOf(null, LIVE, page)).toEqual([]);
  });

  it('in what no visitor could see: another page’s choices, and what the maker keeps for itself', () => {
    expect(
      told((d) => {
        d.choices.touch = { wall: false };
        d.ours = ['Words of ours'];
        d.oldWords = [{ part: 'text', title: false, text: 'Old' }];
      })
    ).toEqual([]);
  });
});

describe('an answer to what a page asks', () => {
  const today = (before: PortalDoc['choices']['x'], after: typeof before) =>
    changesOf(
      { ...LIVE, choices: { today: before } },
      { ...LIVE, choices: { today: after } },
      () => 'today'
    ).map(({ what }) => what);

  it('is none when it says what the page says by itself', () => {
    expect(
      today({}, { turn: true, lettered: false, over: '', signs: [] })
    ).toEqual([]);
    expect(today({ turn: true }, {})).toEqual([]);
    expect(today({ reel: null }, {})).toEqual([]);
  });

  it('is one when it says something else', () => {
    expect(
      today({}, { turn: false, lettered: true, over: 'A journey' })
    ).toEqual(['choice:turn', 'choice:lettered', 'choice:over']);
    expect(today({ signs: ['a', 'b'] }, { signs: ['b', 'a'] })).toEqual([
      'choice:signs',
    ]);
  });
});

describe('a row that was only begun', () => {
  it('is no change until something is in it', () => {
    expect(
      told((d) => {
        d.after = ['', ' '];
        d.voices = [{ text: '', by: '' }];
        d.faq = [{ question: '', answer: ' ' }];
        d.choices[DEFAULT_PORTAL_PAGE].rows = [{ title: '', line: '' }];
        d.choices[DEFAULT_PORTAL_PAGE].lines = [''];
      })
    ).toEqual([]);
    expect(
      told((d) => {
        d.after = ['', 'Rested'];
        d.voices = [{ text: '', by: 'Ana' }];
      })
    ).toEqual(['page after', 'page voices']);
  });
});

describe('a change', () => {
  it('is one for each thing, on the step it was made', () => {
    expect(
      told((d) => {
        d.title = 'Still water';
        d.cover = { key: 'k', w: 1, h: 1, drawn: null };
        d.choices[DEFAULT_PORTAL_PAGE] = { mood: 'dawn', hush: true };
        d.guide.name = 'Ana';
        d.guide.role = 'Guide';
        d.off = ['faq'];
        d.price.once = 5900;
        d.price.memberships = ['t1'];
      })
    ).toEqual([
      'about title',
      'about cover',
      'page choice:mood',
      'page choice:hush',
      'page guide',
      'page off',
      'price once',
      'price memberships',
    ]);
  });

  it('is one when the page is another, however many choices that has', () => {
    expect(told((d) => void Object.assign(d, { page: 'touch' }))).toEqual([
      'about page',
    ]);
    // Naming the space's first page changes nothing.
    expect(
      told((d) => void Object.assign(d, { page: DEFAULT_PORTAL_PAGE }))
    ).toEqual([]);
  });

  it('is one price by the month, for its two', () => {
    expect(
      told((d) => {
        d.price.monthly = 1500;
        d.price.yearly = 15_000;
      })
    ).toEqual(['price monthly']);
  });
});

describe('on the path', () => {
  it('a new stage and one taken out are each one change, and move nothing else', () => {
    expect(
      told((d) => {
        d.stages.splice(0, 1, stage('s3', 'a'));
      })
    ).toEqual(['path stage:s3:new', 'path stage:s1:gone']);
  });

  it('stages in another order are one change', () => {
    expect(told((d) => d.stages.reverse())).toEqual(['path stages']);
  });

  it('practices added, and practices in another order, are told apart', () => {
    expect(
      told((d) => d.stages[1]?.practices.push({ content: 'd', tryIt: false }))
    ).toEqual(['path stage:s2:practices']);
    expect(told((d) => d.stages[0]?.practices.reverse())).toEqual([
      'path stage:s1:order',
    ]);
  });

  it('one that can be tried first is its own change, and goes with the practice that goes', () => {
    const tried = structuredClone(LIVE);
    const [first] = tried.stages[0]?.practices ?? [];
    if (first) first.tryIt = true;
    const says = (live: PortalDoc, draft: PortalDoc) =>
      changesOf(live, draft, page).map(({ what }) => what);
    expect(says(LIVE, tried)).toEqual(['stage:s1:tryIt']);
    const without = structuredClone(tried);
    without.stages[0]?.practices.shift();
    expect(says(tried, without)).toEqual(['stage:s1:practices']);
  });
});

describe('the words for the ways to pay', () => {
  const way = (name: string, points: string[] = []) => ({
    name,
    line: '',
    points,
  });

  it('are one change, in what is sold before and after', () => {
    expect(
      told((d) => {
        d.payWords.ways.purchase = way('Walk with me');
        d.payWords.best = 'tier:t1';
        d.payWords.note = 'Begin tonight';
      })
    ).toEqual(['price payWords']);
  });

  it('are none for a way nobody is offered, or a line only begun', () => {
    expect(
      told((d) => {
        d.payWords.ways['subscription-monthly'] = way('A month');
        d.payWords.ways.purchase = way(' ', ['']);
        d.payWords.best = 'subscription-annual';
      })
    ).toEqual([]);
    // Turned on with words it had: that it is sold is the one change.
    expect(
      told((d) => {
        d.price.monthly = 900;
        d.price.yearly = 9000;
        d.payWords.ways['subscription-monthly'] = way('A month');
      })
    ).toEqual(['price monthly']);
  });
});

it('an old page’s first picture that became the cover is one change', () => {
  const FIRST = { key: 'old', w: 3, h: 2 };
  const draft = structuredClone(LIVE);
  draft.cover = { ...FIRST, drawn: null };
  expect(
    changesOf({ ...LIVE, firstPicture: FIRST }, draft, page).map((c) => c.what)
  ).toEqual(['cover']);
});
