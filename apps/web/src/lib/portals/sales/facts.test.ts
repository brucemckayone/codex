import { describe, expect, it } from 'vitest';
import * as m from '$paraglide/messages';
import type { DocWay, PortalDocument, WayId } from './document';
import {
  action,
  afterPaying,
  holds,
  kindOf,
  NOT_YET,
  OFF_SALE,
  ordinal,
  pace,
  plural,
  standing,
  sum,
  unsure,
} from './facts';

const way = (id: WayId, short: string): DocWay => ({
  id,
  pathId: id,
  name: id,
  own: false,
  price: short,
  per: '',
  keep: '',
  button: '',
  short,
});
const month = way('month', '£7 a month');
const member = way('member', '£15 a month');
const year = way('year', '£70 a year');
const once = way('once', '£876');

const doc = (over: Partial<PortalDocument> = {}): PortalDocument => ({
  org: 'MARROW',
  title: 'Bone Deep',
  line: null,
  forYou: null,
  after: [],
  needs: null,
  guide: null,
  film: null,
  stages: [
    {
      i: 0,
      num: 'I',
      name: 'Arriving',
      named: true,
      gloss: null,
      about: null,
      image: null,
      practices: [{ title: 'Vibration', kind: 'Recording', min: 9 }],
      min: 9,
      depth: 0.6,
      dawn: 0,
    },
  ],
  totals: { stages: 1, practices: 1, min: 9 },
  voices: [],
  faq: [],
  cover: null,
  offer: { state: 'open', ways: [once] },
  ...over,
});
const selling = (...ways: [DocWay, ...DocWay[]]) =>
  doc({ offer: { state: 'open', ways } });

describe('the main button', () => {
  it('leads with the first way, and says "from" only when there are others', () => {
    expect(action(selling(once))).toEqual({
      label: 'Begin for £876',
      brief: 'Begin for £876',
      second: null,
    });
    expect(action(selling(month, member, once))).toEqual({
      label: 'Begin from £7 a month',
      brief: 'From £7 a month',
      second: 'or £876 once',
    });
    expect(action(selling(month, year))?.second).toBeNull();
  });

  it('is not there when nothing can be bought', () => {
    expect(action(doc({ offer: { state: 'closed' } }))).toBeNull();
    expect(
      action(doc({ offer: { state: 'paused', head: 'a', text: 'b' } }))
    ).toBeNull();
  });

  it('still leads to the checkout when the price could not be read, and says no price', () => {
    const unread = doc({ offer: { state: 'unread' } });
    expect(action(unread)?.label).toBe('See how to join');
    expect(JSON.stringify([action(unread), standing(unread)])).not.toContain(
      '£'
    );
  });
});

describe('what stands in the price’s place', () => {
  it('has its own words for each reason, and none when it can be bought', () => {
    const heads = [
      doc({ offer: { state: 'closed' } }),
      doc({ offer: { state: 'closed', offSale: true } }),
      doc({ offer: { state: 'unread' } }),
      doc({ offer: { state: 'paused', head: 'Access paused', text: 'x' } }),
    ].map((d) => standing(d)?.head);
    expect(new Set(heads).size).toBe(4);
    expect(heads.every(Boolean)).toBe(true);
    expect(standing(doc())).toBeNull();
  });

  it('says "yet" only of one that was never on sale, and otherwise what the checkout says', () => {
    const head = (offSale?: true) =>
      standing(doc({ offer: { state: 'closed', offSale } }))?.head;
    expect([head(), head(true)]).toEqual([NOT_YET, OFF_SALE]);
    expect(OFF_SALE).toBe(m.drawn_co_closed());
  });
});

describe('what happens after paying', () => {
  it('names the first practice, and what each way really keeps open', () => {
    expect(afterPaying(doc(), 'once')).toEqual([
      'You land inside.',
      'Vibration is waiting. It takes 9\u00a0min.',
      'It stays open to you, with no end date.',
    ]);
    for (const id of ['month', 'year', 'member'] as const)
      expect(afterPaying(doc(), id).at(-1)).toContain('it closes when');
  });

  it('promises no stage and no practice before there are any', () => {
    expect(afterPaying(doc({ stages: [] }), 'once')).toEqual([
      'It stays open to you, with no end date.',
    ]);
    const [first] = doc().stages;
    const empty = { ...first, practices: [] };
    expect(afterPaying(doc({ stages: [empty, empty] }), 'once')).toEqual([
      'You land inside, with every stage open.',
      'It stays open to you, with no end date.',
    ]);
  });

  it('says every stage only where there is more than one', () => {
    const [first] = doc().stages;
    const of = (n: number) =>
      doc({ stages: Array.from({ length: n }, () => first) });
    expect([0, 1, 2, 5].map((n) => afterPaying(of(n), 'once')[0])).toEqual([
      'It stays open to you, with no end date.',
      'You land inside.',
      'You land inside, with every stage open.',
      'You land inside, with every stage open.',
    ]);
    expect([1, 2, 5].map((n) => pace(of(n)))).toEqual([
      'Go at your own pace.',
      'Every stage opens at once. Go at your own pace.',
      'Every stage opens at once. Go at your own pace.',
    ]);
  });
});

describe('for someone who is not sure', () => {
  it('speaks of one month only where one can be bought beside the whole', () => {
    expect(unsure(selling(month, once))).toContain('single month');
    expect(unsure(selling(member, once))).toContain('single month');
    expect(unsure(selling(once))).toBeNull();
    expect(unsure(selling(month))).toBeNull();
    expect(unsure(doc({ offer: { state: 'closed' } }))).toBeNull();
  });
});

describe('counting', () => {
  it('writes numbers as words to twelve, and holds them to their noun', () => {
    expect(plural(1, 'stage')).toBe('one\u00a0stage');
    expect(plural(12, 'stage')).toBe('twelve\u00a0stages');
    expect(plural(13, 'stage')).toBe('13\u00a0stages');
  });

  it('says a length only when there is one', () => {
    expect(sum(doc())).toBe('One\u00a0stage, one\u00a0practice, 9\u00a0min');
    expect(sum(doc({ totals: { stages: 0, practices: 0, min: null } }))).toBe(
      null
    );
    expect(sum(doc({ totals: { stages: 3, practices: 0, min: null } }))).toBe(
      'Three\u00a0stages'
    );
    expect(holds({ practices: [], min: null })).toBeNull();
    expect(kindOf({ title: '', kind: 'Reading', min: null })).toBe('Reading');
    expect(kindOf({ title: '', kind: 'Film', min: 75 })).toBe(
      'Film, 1\u00a0h\u00a015\u00a0min'
    );
  });

  it('ordinals: words to twelve, then 13th, 21st, 111th', () => {
    expect([0, 11, 12, 20, 21, 22, 110].map(ordinal)).toEqual([
      'first',
      'twelfth',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '111th',
    ]);
  });
});
