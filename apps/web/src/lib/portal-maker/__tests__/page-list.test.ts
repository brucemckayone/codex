/** What the page a portal uses shows of it, what it asks, and the list of its parts. */
import type { PortalDoc } from '@codex/shared-types';
import { PORTAL_PAGES, TODAY_PAGE } from '@codex/validation/pure';
import { describe, expect, it } from 'vitest';
import { DRAWN_PAGES } from '$lib/portals/sales/drawn-pages';
import { blankPortal } from '../blank';
import {
  answer,
  answerOf,
  cardOf,
  leftOutBy,
  leftOutByAll,
  misfitOf,
  offeredWith,
  questionOf,
} from '../page-cards';
import { letOn, looksOf, placeAt, placesOf } from '../page-list';
import {
  askOf,
  leftOutWords,
  misfitWords,
  unshownOnPath,
  wordsOf,
} from '../page-words';
import { freshStage } from '../path';

const doc = (over: Partial<PortalDoc> = {}): PortalDoc => ({
  ...blankPortal('Ash'),
  ...over,
});
const stages = (n: number, over = {}) =>
  Array.from({ length: n }, (_, i) => ({
    ...freshStage(`S${i + 1}`),
    id: `s${i}`,
    ...over,
  }));
const today = cardOf(TODAY_PAGE);
const through = cardOf('through');
const PICTURE = { key: 'k', w: 1, h: 1 };

describe('the pages', () => {
  it('to choose from are the ones the app draws, and only today’s beside it', () => {
    expect(offeredWith('light').map(({ id }) => id)).toEqual([...DRAWN_PAGES]);
    expect(offeredWith(TODAY_PAGE).map(({ id }) => id)).toEqual([TODAY_PAGE]);
  });

  it('are drawn by the one in their place while they are not made', () => {
    expect(cardOf('touch').id).toBe('touch');
    for (const id of ['letters', 'nonsense', ''])
      expect(cardOf(id).id).toBe('through');
  });

  it('each have words, and so has everything they ask', () => {
    for (const card of PORTAL_PAGES) {
      expect(wordsOf(card).name()).toBeTruthy();
      expect(wordsOf(card).line()).toBeTruthy();
      for (const question of card.questions) {
        const words = askOf(card, question.key);
        expect(words.label()).toBeTruthy();
        const options =
          question.kind === 'choice'
            ? [...question.options, question.start]
            : [];
        for (const option of options)
          expect(
            words.options?.[option]?.(),
            `${card.id} ${option}`
          ).toBeTruthy();
      }
    }
  });
});

describe('what a page leaves out', () => {
  const full = doc({
    line: 'x',
    needs: 'A candle',
    guide: { name: 'Nell', role: '', words: '', picture: PICTURE },
    stages: stages(6, { about: 'More', picture: PICTURE }),
  });

  it('is only said of what is filled in', () => {
    expect(leftOutBy(today, doc())).toEqual([]);
    expect(leftOutBy(today, doc({ needs: '  ' }))).toEqual([]);
    expect(leftOutBy(today, full)).toEqual(['needs', 'guidePicture']);
    expect(leftOutBy(through, full)).toEqual(['needs']);
    expect(leftOutByAll([today, through], full)).toEqual(['needs']);
    expect(leftOutByAll([today], full)).toEqual(['needs', 'guidePicture']);
    expect(leftOutByAll([today, through], doc())).toEqual([]);
  });

  it('grows with the stages where a page has room for so many', () => {
    const more = {
      ...full,
      stages: stages(7, { about: 'More', picture: PICTURE }),
    };
    expect(leftOutBy(today, more)).toEqual([
      'needs',
      'guidePicture',
      'stageAbout',
      'stagePicture',
    ]);
    expect(leftOutBy(through, more)).toEqual(['needs']);
  });

  it('is said in words', () => {
    expect(leftOutWords([])).toBe('');
    expect(leftOutWords(['needs'])).toBe('Doesn’t show “What to have ready”.');
    expect(leftOutWords(['needs', 'guidePicture', 'stageAbout'])).toBe(
      'Doesn’t show “What to have ready”, the guide’s photograph or the longer words about each stage.'
    );
  });

  it('is said on the path of the stages, and only of them', () => {
    expect(unshownOnPath(['needs', 'guidePicture'])).toBe('');
    expect(unshownOnPath(['needs', 'stageAbout', 'stagePicture'])).toBe(
      'With this many stages, your page doesn’t show the longer words about each stage or every stage’s picture.'
    );
  });

  it('is not the number of stages: that is advice', () => {
    const said = (n: number) =>
      misfitWords(misfitOf(through, { stages: stages(n) }));
    expect(said(1)).toBe('This page suits 2 to 12 stages. Yours has 1.');
    expect(said(13)).toContain('Yours has 13.');
    expect([said(2), said(12), said(0)]).toEqual(['', '', '']);
    expect(misfitOf(today, { stages: stages(1) })).toBeNull();
  });
});

describe('an answer', () => {
  const at = (key: string) => {
    const question = questionOf(today, key);
    if (!question) throw new Error(key);
    return question;
  };

  it('is what it starts as until it is given, each of its own kind', () => {
    const none = doc();
    expect(answerOf(none, today, at('turn'))).toBe(true);
    expect(answerOf(none, today, at('lettered'))).toBe(false);
    expect(answerOf(none, today, at('over'))).toBe('');
    expect(answerOf(none, today, at('signs'))).toEqual([]);
    expect(answerOf(none, today, at('reel'))).toBeNull();
  });

  it('of another kind counts as none', () => {
    const odd = doc({
      choices: {
        today: {
          turn: 'yes',
          signs: 'one',
          feels: ['a'],
          over: true,
          reel: [],
        },
      },
    });
    expect(answerOf(odd, today, at('turn'))).toBe(true);
    expect(answerOf(odd, today, at('signs'))).toEqual([]);
    expect(answerOf(odd, today, at('feels'))).toEqual([]);
    expect(answerOf(odd, today, at('over'))).toBe('');
    expect(answerOf(odd, today, at('reel'))).toBeNull();
  });

  it('is kept under its page, beside the others', () => {
    const d = doc({ choices: { through: { world: 'mist' } } });
    answer(d, today, 'over', 'A journey');
    answer(d, today, 'turn', false);
    expect(d.choices).toEqual({
      through: { world: 'mist' },
      today: { over: 'A journey', turn: false },
    });
  });
});

describe('the parts', () => {
  const list = (d: PortalDoc, card = through) =>
    placesOf(d, card).map(({ id, on, missing }) => {
      const state = on === null ? '' : on ? ' on' : ' off';
      return `${id}${state}${missing ? ' empty' : ''}`;
    });

  it('of a drawn page, as a visitor meets them', () => {
    const d = doc({
      forYou: 'You',
      stages: stages(2),
      guide: { name: 'Nell', role: '', words: '', picture: null },
      off: ['guide'],
    });
    expect(list(d)).toEqual([
      'start',
      'why on',
      'stage-1',
      'stage-2',
      'guide off',
      'voices on empty',
      'price',
      'faq on empty',
    ]);
  });

  it('of today’s page have its own among them, and its questions in their place', () => {
    const places = placesOf(doc({ after: ['x'] }), today);
    expect(list(doc({ after: ['x'] }), today)).toEqual([
      'start',
      'why on empty',
      'after on',
      'feel on empty',
      'reel on empty',
      'guide on empty',
      'voices on empty',
      'faq on empty',
      'price',
    ]);
    const asked = places.flatMap(({ asks }) => asks);
    const about = looksOf(today).map(({ key }) => key);
    const switches = ['turn', 'feel', 'reelOn'];
    // Every question has one place, and none is forgotten.
    expect([...asked, ...about, ...switches].sort()).toEqual(
      today.questions.map(({ key }) => key).sort()
    );
    expect(about).toEqual(['world', 'lettered']);
  });

  it('have what one page shows of them and another doesn’t', () => {
    const fields = (id: string, card = through) =>
      placesOf(doc(), card).find((place) => place.id === id)?.fields;
    expect(fields('guide')).toEqual(['guide', 'guidePicture']);
    expect(fields('guide', today)).toEqual(['guide']);
    // No page shows what to have ready yet, so none asks for it.
    expect(fields('why')).toEqual(['forYou', 'after']);
  });

  it('say why nobody sees them', () => {
    const missing = (d: PortalDoc, id: string, card = through) =>
      placesOf(d, card).find((place) => place.id === id)?.missing;
    const guide = { name: '', role: '', words: 'Come', picture: null };
    expect(missing(doc({ guide }), 'guide')).toBe(
      'Not shown until it has a name'
    );
    expect(missing(doc(), 'guide')).toBe('Not written, so not shown');
    // Of today's: a title over nothing is nothing.
    const titled = (choices: PortalDoc['choices']['x']) =>
      missing(doc({ choices: { today: choices } }), 'after', today);
    expect(titled({ nowTitle: 'Now' })).toBe('Not written, so not shown');
    expect(titled({ before: ['Tired'] })).toBe('');
  });

  it('are left off and put back, each where it is kept', () => {
    const d = doc({ off: ['faq'] });
    letOn(d, today, 'guide', false);
    letOn(d, today, 'guide', false);
    letOn(d, today, 'faq', true);
    letOn(d, today, 'feel', false);
    expect(d.off).toEqual(['guide']);
    expect(d.choices).toEqual({ today: { feel: false } });
    letOn(d, today, 'price', false);
    expect(d.off).toEqual(['guide']);
  });

  it('are found from what was pressed on the page', () => {
    const at = (part: string, card = through) =>
      placeAt(placesOf(doc({ stages: stages(1) }), card), part)?.id ?? null;
    expect(
      ['title', 'start', 'stage-1', 'guide', 'whole'].map((p) => at(p))
    ).toEqual(['start', 'start', 'stage-1', 'guide', null]);
    // Said together on a drawn page, and apart on today's.
    expect([at('after'), at('after', today)]).toEqual(['why', 'after']);
  });
});
