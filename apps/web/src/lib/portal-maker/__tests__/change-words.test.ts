/**
 * What is said of each change: what was, what will be, and what it means for
 * people inside. That every change there can be has words is held on made-up
 * portals; what the words are, on the ones that matter.
 */
import type { PortalDoc } from '@codex/shared-types';
import { DEFAULT_PORTAL_PAGE } from '@codex/validation/pure';
import { describe, expect, it } from 'vitest';
import { busyPortals } from '../__fixtures__/busy-portal';
import { blankPortal } from '../blank';
import { type Known, sayChange } from '../change-words';
import { changesOf } from '../changes';
import { freshStage, movePiece, takePieceOut, takeStageOut } from '../path';

const page = (doc: PortalDoc) => doc.page ?? DEFAULT_PORTAL_PAGE;
const piece = (title: string) => ({
  title,
  kind: 'audio' as const,
  minutes: 4,
  picture: null,
  published: true,
  leavesLibrary: false,
  portalsOnly: false,
  gone: false,
  left: false,
});
const KNOWN: Known = {
  pieces: { a: piece('Breath'), b: piece('Bone'), x: piece('Salt bath') },
  films: { f1: { title: 'The door', minutes: 2, gone: false } },
  memberships: [
    { id: 't1', name: 'Circle', monthly: 1500, yearly: 15000, hidden: false },
    { id: 't2', name: 'Elders', monthly: 3000, yearly: 30000, hidden: false },
  ],
  inside: { bought: 2, given: 0, monthly: 1, members: 0 },
  payers: { monthly: 2, yearly: 1 },
  page,
};
const stage = (id: string, name: string, ...pieces: string[]) => ({
  ...freshStage(name),
  id,
  practices: pieces.map((content) => ({ content, tryIt: false })),
});
const LIVE: PortalDoc = {
  ...blankPortal('Quiet water'),
  after: ['You sleep', 'You wake'],
  faq: [{ question: 'How long?', answer: 'A year' }],
  guide: { name: 'Luz', role: 'Guide', words: '', picture: null },
  cover: { key: 'c1', w: 4, h: 3, drawn: 'red' },
  stages: [stage('s1', 'Arrive', 'a', 'b'), stage('s2', 'Stay')],
  price: { once: 4900, monthly: 900, yearly: 9000, memberships: ['t1', 't2'] },
};
function said(
  change: (doc: PortalDoc) => void,
  known: Partial<Known> = {},
  live = LIVE
) {
  const draft = structuredClone(live);
  change(draft);
  return changesOf(live, draft, page).map((one) =>
    sayChange(one, live, draft, { ...KNOWN, ...known })
  );
}

describe('of words', () => {
  it('says the old and the new, and "Nothing" for an empty one', () => {
    expect(
      said((d) => {
        d.title = 'Still water';
        d.line = 'Ten nights';
      })
    ).toEqual([
      {
        title: 'Its name',
        was: ['Quiet water'],
        now: ['Still water'],
        note: '',
      },
      {
        title: 'What it is, in a line',
        was: ['Nothing'],
        now: ['Ten nights'],
        note: '',
      },
    ]);
  });

  it('says only what differs in a list, and when it is only the order', () => {
    expect(
      said((d) => {
        d.after = ['You sleep', '', 'You laugh'];
      })
    ).toMatchObject([{ was: ['You wake'], now: ['You laugh'] }]);
    expect(
      said((d) => {
        d.after.reverse();
      })
    ).toMatchObject([{ was: [], now: ['The same, in another order'] }]);
  });

  it('says a part that is left off, and one that is back, by its name', () => {
    expect(
      said(
        (d) => {
          d.off = ['faq'];
        },
        {},
        { ...LIVE, off: ['guide'] }
      )
    ).toMatchObject([
      { was: [], now: ['Questions, left off', 'Who leads it, shown again'] },
    ]);
  });

  it('says nothing of a part that was left off and still is', () => {
    expect(
      said(
        (d) => {
          d.off = ['faq', 'voices'];
        },
        {},
        { ...LIVE, off: ['faq'] }
      )
    ).toMatchObject([{ was: [], now: ['What people said, left off'] }]);
  });

  it('of who leads it speaks of the photograph only when it is another', () => {
    const picture = { key: 'g', w: 1, h: 1 };
    expect(
      said(
        (d) => {
          d.guide.name = 'Luzura';
        },
        {},
        { ...LIVE, guide: { ...LIVE.guide, picture } }
      )
    ).toMatchObject([{ was: ['Luz'], now: ['Luzura'], note: '' }]);
  });
});

describe('of the path', () => {
  it('says a practice that moved is somewhere, and promises nobody anything', () => {
    const [from, to] = said((d) => {
      movePiece(d, { stage: 's1', content: 'b' }, { stage: 's2', gap: 0 });
    });
    expect(from).toEqual({
      title: 'The practices in Arrive',
      was: ['Bone, now in Stay'],
      now: [],
      note: '',
    });
    expect(to).toMatchObject({ was: [], now: ['Bone, from Arrive'], note: '' });
  });

  it('says what people inside keep, and what they get', () => {
    const change = (d: PortalDoc) => {
      takePieceOut(d, { stage: 's1', content: 'a' });
      d.stages[0]?.practices.push({ content: 'x', tryIt: false });
    };
    expect(said(change)).toEqual([
      {
        title: 'The practices in Arrive',
        was: ['Breath'],
        now: ['Salt bath'],
        note: 'Everyone inside gets what you put in. People inside keep what you take out. New people don’t get it.',
      },
    ]);
    const nobody = { bought: 0, given: 0, monthly: 0, members: 0 };
    expect(said(change, { inside: nobody })).toMatchObject([{ note: '' }]);
  });

  it('says what a new stage holds, and that an empty one holds nothing yet', () => {
    const added = (...pieces: string[]) =>
      said((d) => {
        d.stages.push(stage('s3', 'Leave', ...pieces));
      }).filter(({ title }) => title === 'A new stage, Leave');
    expect(added('x', 'a')).toMatchObject([
      { was: [], now: ['Salt bath', 'Breath'] },
    ]);
    expect(added()).toMatchObject([
      { was: [], now: ['No practices in it yet'] },
    ]);
  });

  it('names a stage that was taken out by the name it had', () => {
    expect(
      said((d) => {
        takeStageOut(d, 's1');
      })
    ).toMatchObject([
      { title: 'Arrive, taken out', was: ['Breath', 'Bone'], now: [] },
    ]);
  });
});

describe('of money', () => {
  it('a one-off price: both, who has it already, and who is at the checkout', () => {
    expect(
      said((d) => {
        d.price.once = 6500;
      })
    ).toEqual([
      {
        title: 'The price to buy it once',
        was: ['£49'],
        now: ['£65'],
        note: 'The 2 people who bought it already have it. A new price never touches them.\nSomebody who is at the checkout just then still pays the old price.',
      },
    ]);
    // Nobody can be at the checkout of a way that wasn't sold.
    expect(
      said(
        (d) => {
          d.price.once = 6500;
        },
        { inside: { ...KNOWN.inside, bought: 0 } },
        { ...LIVE, price: { ...LIVE.price, once: null } }
      )
    ).toMatchObject([{ was: ['Not sold this way'], note: '' }]);
  });

  it('a monthly one: nothing of another price, and who goes on paying when it ends', () => {
    expect(
      said((d) => {
        d.price.monthly = 1200;
      })
    ).toMatchObject([
      {
        was: ['£9 a month, or £90 a year'],
        now: ['£12 a month, or £90 a year'],
        // While somebody pays it that stands in the way, and is said there.
        note: '',
      },
    ]);
    expect(
      said((d) => {
        d.price.monthly = null;
        d.price.yearly = null;
      })
    ).toMatchObject([
      {
        now: ['Not sold this way'],
        note: '3 people pay by the month or the year now. They keep the portal, and go on paying until they stop. They get no email.\nSomebody who is at the checkout just then can still begin.',
      },
    ]);
    expect(
      said(
        (d) => {
          d.price.monthly = null;
          d.price.yearly = null;
        },
        { payers: { monthly: 0, yearly: 0 } }
      )
    ).toMatchObject([
      { note: 'Somebody who is at the checkout just then can still begin.' },
    ]);
  });

  it('the best of the ways in, but not of one that wasn’t there: its price is said', () => {
    const live: PortalDoc = {
      ...LIVE,
      price: { ...LIVE.price, monthly: null, yearly: null },
      payWords: { ways: {}, best: 'tier:t1', note: 'Come' },
    };
    const words = (best: string) =>
      said(
        (d) => {
          d.price = { ...LIVE.price };
          d.payWords = { ways: {}, best, note: 'Come in' };
        },
        {},
        live
      ).find(({ title }) => title === 'Your own words beside the prices');
    expect(words('tier:t2')).toMatchObject({
      was: ['Marked as the best: Circle', 'Come'],
      now: ['Marked as the best: Elders', 'Come in'],
    });
    expect(words('subscription-monthly')?.now).toEqual(['Come in']);
  });

  it.each([
    ['purchase', 'Buy it once'],
    ['subscription-monthly', 'Pay monthly for this portal'],
    ['subscription-annual', 'Pay yearly for this portal'],
    ['tier:t2', 'Elders'],
  ])('the best of the ways in by its own name: %s', (best, name) => {
    expect(
      said((d) => {
        d.payWords.best = best;
      })
    ).toMatchObject([{ now: [`Marked as the best: ${name}`] }]);
  });

  it('a membership that is taken off takes the portal away from somebody, so it is always said', () => {
    const [change] = said(
      (d) => {
        d.price.memberships = ['t2'];
      },
      { inside: { bought: 0, given: 0, monthly: 0, members: 0 } }
    );
    expect(change).toEqual({
      title: 'The memberships that open it',
      was: ['Circle'],
      now: ['Nothing'],
      note: 'People with Circle keep the portal until the time they have paid for is over. Then they lose it, unless they have it another way.',
    });
    expect(
      said(
        (d) => {
          d.price.memberships = ['t1', 't2'];
        },
        {},
        { ...LIVE, price: { ...LIVE.price, memberships: ['t1'] } }
      )
    ).toMatchObject([{ now: ['Elders'], note: '' }]);
  });
});

describe('of pictures', () => {
  it('one that is taken off or replaced is kept a week, and a first one leaves none behind', () => {
    const week =
      'The old one is kept for seven days, in case you want it back. No page shows it.';
    expect(
      said((d) => {
        d.cover = { key: 'c2', w: 4, h: 3, drawn: null };
      })
    ).toMatchObject([
      { was: ['The old picture'], now: ['A new picture'], note: week },
    ]);
    expect(
      said((d) => {
        d.guide.picture = { key: 'g', w: 1, h: 1 };
      })
    ).toMatchObject([{ was: [], now: ['A new photograph'], note: '' }]);
    expect(
      said((d) => {
        if (d.cover) d.cover.drawn = 'blue';
      })
    ).toMatchObject([
      { was: [], now: ['The same picture, drawn anew'], note: '' },
    ]);
  });
});

describe('every change there can be', () => {
  it('has a name, says something, and never the same twice over', () => {
    const kinds = new Set<string>();
    const pieces = Object.fromEntries(
      [...'abcdefxy'].map((id) => [id, piece(`Practice ${id}`)])
    );
    for (const { seed, live, draft, changes } of busyPortals())
      for (const change of changes) {
        const { title, was, now, note } = sayChange(change, live, draft, {
          ...KNOWN,
          pieces,
        });
        const all = [title, note, ...was, ...now].join(' | ');
        expect([seed, change.what, title !== '']).toEqual([
          seed,
          change.what,
          true,
        ]);
        // A stage with nothing in it is only named as it goes.
        const bare = title.endsWith(', taken out') && !note;
        expect([
          seed,
          change.what,
          bare || was.length + now.length > 0,
        ]).toEqual([seed, change.what, true]);
        if (!bare)
          expect([seed, change.what, was]).not.toEqual([
            seed,
            change.what,
            now,
          ]);
        expect(all).not.toMatch(/undefined|null|NaN|\[object|\{\w+\}/);
        kinds.add(change.what.replace(/:[^:]+:/, ':id:'));
      }
    // Each kind the maker can make was among them.
    expect([...kinds].sort()).toEqual([
      'after',
      'choice:world',
      'cover',
      'line',
      'memberships',
      'monthly',
      'off',
      'once',
      'page',
      'payWords',
      'stage:id:gone',
      'stage:id:name',
      'stage:id:new',
      'stage:id:order',
      'stage:id:picture',
      'stage:id:practices',
      'stage:id:tryIt',
      'stages',
      'title',
      'voices',
    ]);
  });
});
