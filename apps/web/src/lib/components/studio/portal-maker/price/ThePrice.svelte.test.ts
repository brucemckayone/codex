/**
 * The price as its creator sets it, with a real draft: what is typed, what each
 * switch does and gives back, what is said beside a price that is wrong, and
 * who keeps what they have. Nothing here reaches a server but the draft.
 */
import type {
  OpenPortal,
  PortalDocPrice,
  PortalMembership,
} from '@codex/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$lib/portals/engraving/draw-cover', () => ({ drawCover: vi.fn() }));

import { blankPortal } from '$lib/portal-maker/blank';
import { createMaker, type Maker } from '$lib/portal-maker/maker.svelte';
import ThePrice from './ThePrice.svelte';

let component: ReturnType<typeof mount> | null = null;
let maker: Maker | null = null;
let portal = 0;

beforeEach(() => localStorage.clear());
afterEach(() => {
  if (component) unmount(component);
  component = null;
  maker?.dispose();
  document.body.innerHTML = '';
});

const NONE: PortalDocPrice = {
  once: null,
  monthly: null,
  yearly: null,
  memberships: [],
};
const membership = (
  id: string,
  name: string,
  monthly: number,
  hidden = false
): PortalMembership => ({ id, name, monthly, yearly: monthly * 10, hidden });
const MEMBER = membership('m', 'Marrow member', 499);
const CIRCLE = membership('c', 'Marrow circle', 1800);
const OLD = membership('o', 'Founders', 300, true);

function show(
  price: Partial<PortalDocPrice> = {},
  over: Partial<OpenPortal> = {}
) {
  portal += 1;
  const draft = { ...blankPortal('Ash'), price: { ...NONE, ...price } };
  const made = createMaker(
    {
      id: `p${portal}`,
      state: 'draft',
      pageUp: false,
      slug: 'ash',
      onFront: false,
      rev: 1,
      draft,
      live: null,
      pictures: {},
      pieces: {},
      inside: { bought: 0, given: 0, monthly: 0, members: 0 },
      memberships: [MEMBER, CIRCLE],
      payoutsReady: true,
      payoutsOf: { you: true },
      makerIsHere: true,
      spacePayoutsReady: true,
      spacePayoutsOf: { you: true },
      lastPlan: null,
      liveRev: 'l1',
      payers: { monthly: 0, yearly: 0 },
      plansReady: true,
      fee: { percent: 1000, least: 25 },
      from: 'maker',
      films: {},
      oldParts: null,
      oldLine: null,
      ...over,
    },
    { id: 'o1', name: 'MARROW', slug: 'marrow' } as never,
    { save: vi.fn(async () => ({ ok: true, rev: 2, savedAt: '' })) } as never
  );
  maker = made;
  component = mount(ThePrice, {
    target: document.body,
    props: { maker: made },
  });
  flushSync();
  return { desk: made.desk, price: () => made.desk.doc.price };
}
const liveAt = (price: Partial<PortalDocPrice>) => ({
  live: { ...blankPortal('Ash'), price: { ...NONE, ...price } },
});

const words = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const way = (title: string) =>
  [...document.querySelectorAll('section')].find(
    (s) => s.querySelector('h2')?.textContent === title
  ) as HTMLElement;
const ONCE = 'Buy it once';
const MONTHLY = 'Pay monthly for this portal';
const MEMBERS = 'Included in a membership';
const switchOf = (title: string) =>
  way(title).querySelector('[role=switch]') as HTMLButtonElement;
const isOn = (title: string) =>
  switchOf(title).getAttribute('aria-checked') === 'true';
const turn = (title: string) => {
  switchOf(title).click();
  flushSync();
};
const box = (label: string) => {
  const own = [...document.querySelectorAll('label')].find(
    (l) => l.textContent === label
  );
  return document.getElementById(own?.htmlFor ?? '') as HTMLInputElement;
};
const [BOX_ONCE, BOX_MONTH, BOX_YEAR] = [
  'Price to buy it once',
  'Price a month',
  'Price a year',
];
const type = (label: string, text: string) => {
  const at = box(label);
  at.value = text;
  at.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
};
const leave = (label: string) => {
  box(label).dispatchEvent(new Event('blur'));
  flushSync();
};
/** What is said beside a box, as it is read out with it. */
const saidOf = (label: string) => {
  const at = box(label);
  const said = document.getElementById(
    at.getAttribute('aria-describedby') ?? ''
  );
  return {
    wrong: at.getAttribute('aria-invalid') === 'true',
    words: said?.textContent ?? '',
  };
};
const tick = (name: string) => {
  const row = [
    ...way(MEMBERS).querySelectorAll<HTMLButtonElement>('button.tier'),
  ].find((b) => b.textContent?.includes(name));
  row?.click();
  flushSync();
};
const press = (label: string) => {
  [...document.querySelectorAll('button')]
    .find((b) => b.textContent?.trim() === label)
    ?.click();
  flushSync();
};

describe('a price', () => {
  it('reaches the draft with every letter, and stands as it is typed', () => {
    const { price } = show({ once: 5000 });
    expect(box(BOX_ONCE).value).toBe('50');
    type(BOX_ONCE, '12.');
    expect([price().once, box(BOX_ONCE).value]).toEqual([1200, '12.']);
    type(BOX_ONCE, '12.5');
    expect([price().once, box(BOX_ONCE).value]).toEqual([1250, '12.5']);
    leave(BOX_ONCE);
    expect(box(BOX_ONCE).value).toBe('12.50');
  });

  it('that is emptied stays there to be typed, and says what it needs', () => {
    const { price } = show({ once: 5000 });
    type(BOX_ONCE, '');
    expect(price().once).toBe(0);
    expect(isOn(ONCE)).toBe(true);
    expect(saidOf(BOX_ONCE)).toEqual({
      wrong: true,
      words: '£1 at the least.',
    });
    type(BOX_ONCE, '1');
    expect(saidOf(BOX_ONCE)).toEqual({ wrong: false, words: '' });
  });

  it('higher than the draft can hold is said, and the last good one is kept', () => {
    const { price } = show({ once: 5000 });
    type(BOX_ONCE, '100000.01');
    expect(price().once).toBe(5000);
    expect(box(BOX_ONCE).value).toBe('100000.01');
    expect(saidOf(BOX_ONCE)).toEqual({
      wrong: true,
      words: '£100,000 at the most.',
    });
    leave(BOX_ONCE);
    expect(box(BOX_ONCE).value).toBe('50');
    expect(saidOf(BOX_ONCE)).toEqual({ wrong: false, words: '' });
  });

  it('that is undone while the cursor is in it is seen to be', () => {
    const { desk } = show({ once: 5000 });
    type(BOX_ONCE, '7');
    desk.undo();
    flushSync();
    expect(box(BOX_ONCE).value).toBe('50');
  });

  it('is one step back for all that was typed into it', () => {
    const { desk, price } = show({ once: 5000 });
    for (const text of ['6', '60', '600']) type(BOX_ONCE, text);
    desk.undo();
    expect(price().once).toBe(5000);
  });
});

describe('a way in', () => {
  it('starts at a price somebody could pay, and says so while there is none', () => {
    const { price } = show();
    expect(words()).toContain('Without one of these, nobody can get in.');
    expect(document.querySelectorAll('input')).toHaveLength(0);
    turn(ONCE);
    turn(MONTHLY);
    expect(price()).toMatchObject({
      once: 5000,
      monthly: 1200,
      yearly: 12_000,
    });
    expect(words()).not.toContain('nobody can get in');
  });

  it('turned off and on again is what it was', () => {
    const { price } = show({ once: 7300, monthly: 900, yearly: 9500 });
    for (const title of [ONCE, MONTHLY]) turn(title);
    expect(price()).toEqual(NONE);
    for (const title of [ONCE, MONTHLY]) turn(title);
    expect(price()).toMatchObject({ once: 7300, monthly: 900, yearly: 9500 });
  });

  it('turned on again on another day is as the live portal has it', () => {
    const at = { once: 4900, monthly: 700, yearly: 8000, memberships: ['m'] };
    const { price } = show({}, liveAt(at));
    for (const title of [ONCE, MONTHLY, MEMBERS]) turn(title);
    expect(price()).toEqual(at);
  });

  it('that is emptied and turned off begins again', () => {
    const { price } = show({ once: 5000, monthly: 1500, yearly: 15_000 });
    type(BOX_ONCE, '');
    type(BOX_MONTH, '');
    for (const title of [ONCE, MONTHLY, ONCE, MONTHLY]) turn(title);
    expect(price()).toMatchObject({
      once: 5000,
      monthly: 1200,
      yearly: 12_000,
    });
  });
});

describe('a year', () => {
  it('goes with the month until it is changed', () => {
    const { price } = show({ monthly: 1200, yearly: 12_000 });
    expect(words()).toContain('A year for the price of ten months');
    type(BOX_MONTH, '15');
    expect([price().yearly, box(BOX_YEAR).value]).toEqual([15_000, '150']);
    type(BOX_YEAR, '140');
    expect(words()).not.toContain('ten months');
    type(BOX_MONTH, '18');
    expect(price()).toMatchObject({ monthly: 1800, yearly: 14_000 });
  });

  it.each([
    ['97', 'A year can’t cost more than twelve months: £96 at the most.'],
    ['7.99', 'A year can’t cost less than a month: £8 at the least.'],
    ['', '£1 at the least.'],
  ])('of £%s is wrong, and it says why', (typed, why) => {
    show({ monthly: 800, yearly: 8000 });
    type(BOX_YEAR, typed);
    expect(saidOf(BOX_YEAR)).toEqual({ wrong: true, words: why });
    expect(saidOf(BOX_MONTH).wrong).toBe(false);
  });

  it('that has lost its month is still there to be put right', () => {
    show({ yearly: 8000 });
    expect(isOn(MONTHLY)).toBe(true);
    expect(saidOf(BOX_MONTH)).toEqual({
      wrong: true,
      words: 'It needs a price for a month and one for a year.',
    });
  });
});

describe('what comes in', () => {
  it('is said of one sale and of one month', () => {
    show({ once: 74_800, monthly: 200, yearly: 2000 });
    expect(way(ONCE).textContent).toContain(
      '£673.20 of each £748 comes to MARROW. We keep £74.80'
    );
    // The least that is kept is more than the percentage here.
    expect(way(MONTHLY).textContent).toContain(
      '£1.75 of each £2 comes to MARROW. We keep £0.25'
    );
  });

  it('is not said while it isn’t known', () => {
    show({ once: 74_800 }, { fee: null });
    expect(words()).not.toContain('comes to');
  });

  it('needs payouts: it says so and leads there', () => {
    show({ once: 5000 }, { payoutsReady: false });
    const link = [...document.querySelectorAll('a')].find(
      (a) => a.textContent === 'Set them up'
    );
    expect(link?.getAttribute('href')).toBe('/studio/monetisation');
    expect(words()).toContain('Your payouts aren’t set up');
  });

  it.each([
    ['Ana', 'Only Ana can set them up.'],
    [null, 'Only they can set them up.'],
  ])('needs those of %s: it says whose, and leads nowhere', (name, said) => {
    show(
      { once: 5000 },
      { payoutsReady: false, payoutsOf: { you: false, name } }
    );
    expect(words()).toContain(said);
    expect(words()).not.toContain('Set them up');
    expect(document.querySelector('a[href="/studio/monetisation"]')).toBeNull();
  });

  it('needs none before there is something to sell', () => {
    show({}, { payoutsReady: false });
    expect(words()).not.toContain('payouts');
  });
});

describe('people who have it', () => {
  const inside = { bought: 3, given: 0, monthly: 1, members: 0 };
  // One whose payment is late can't go in just now, and pays all the same.
  const payers = { monthly: 2, yearly: 0 };
  const SOLD = { monthly: 1200, yearly: 12_000 };
  const PAID =
    '2 people pay £12 a month. While they do, that price can’t be changed.';
  /** What stands beside the price, and what it has to press. */
  const note = () => {
    const at = document.querySelector('.price__note');
    return [
      at?.querySelector('p')?.textContent,
      at?.querySelector('button')?.textContent,
    ];
  };

  it('are told of beside what they paid for, before anything is typed', () => {
    show({ once: 5000, ...SOLD }, { inside, payers, ...liveAt(SOLD) });
    expect(way(ONCE).textContent).toContain('The 3 people who bought it');
    expect(way(MONTHLY).textContent).toContain(PAID);
    expect(note()).toEqual([undefined, undefined]);
  });

  it('hold their price: another one says so at once, and is put back by a press', () => {
    const { price } = show(SOLD, { inside, payers, ...liveAt(SOLD) });
    type(BOX_MONTH, '15');
    expect(price()).toMatchObject({ monthly: 1500, yearly: 15_000 });
    expect(note()).toEqual([PAID, 'Put it back']);
    press('Put it back');
    expect(price()).toMatchObject(SOLD);
    expect(note()).toEqual([undefined, undefined]);
    // Nobody pays by the year, so that one is the creator's to change.
    type(BOX_YEAR, '100');
    expect(note()).toEqual([undefined, undefined]);
  });

  it('by the month keep it when that is turned off, and it says so', () => {
    show(SOLD, { inside, payers, ...liveAt(SOLD) });
    turn(MONTHLY);
    expect(words()).toContain(
      '2 people pay by the month or the year now. They keep the portal, and go on paying until they stop. They get no email.'
    );
    expect(words()).not.toContain('can’t be changed');
  });

  it('bring the price back that they pay, when it is turned on again', () => {
    // Not the price that we start with.
    const last = { monthly: 1700, yearly: 16_000 };
    const { price } = show(
      {},
      { inside, payers, ...liveAt({}), lastPlan: last }
    );
    expect(words()).toContain('2 people pay by the month or the year now.');
    turn(MONTHLY);
    expect(price()).toMatchObject(last);
    expect(way(MONTHLY).textContent).toContain(
      '2 people pay £17 a month. While they do, it can only be that price again.'
    );
    type(BOX_MONTH, '20');
    expect(note()[1]).toBe('Make it £17 a month, £160 a year');
    press('Make it £17 a month, £160 a year');
    expect(price()).toMatchObject(last);
  });

  it('are one person, in words for one', () => {
    show(
      { once: 5000, ...SOLD },
      {
        inside: { ...inside, bought: 1 },
        payers: { monthly: 1, yearly: 0 },
        ...liveAt(SOLD),
      }
    );
    expect(words()).toContain('The person who bought it already has it');
    expect(words()).toContain('One person pays £12 a month.');
  });

  it('are not spoken of when there are none', () => {
    show({ once: 5000, ...SOLD }, liveAt(SOLD));
    type(BOX_MONTH, '15');
    expect(words()).not.toContain('bought it');
    expect(words()).not.toContain('pay £');
    expect(note()).toEqual([undefined, undefined]);
  });

  it('are never told of an email that is sent, or of a day', () => {
    const says = [];
    show(SOLD, { inside, payers, ...liveAt(SOLD) });
    says.push(words());
    type(BOX_MONTH, '15');
    says.push(words());
    turn(MONTHLY);
    says.push(words());
    for (const one of says)
      expect(one).not.toMatch(/by email|30 days|renewal|not before/);
  });

  it('while no such price can be set at all: it is put back by a press', () => {
    const { price: now } = show(
      { once: 5000, ...SOLD },
      { inside, payers, plansReady: false, ...liveAt(SOLD) }
    );
    expect(words()).not.toContain('can’t be changed from here yet');
    turn(MONTHLY);
    expect(words()).toContain(
      'The monthly price can’t be changed from here yet. It is £12 a month and £120 a year now.'
    );
    expect(words()).not.toContain('go on paying');
    press('Put it back');
    expect(now()).toMatchObject(SOLD);
    expect(isOn(MONTHLY)).toBe(true);
  });
});

describe('what stands in the way of any price', () => {
  it('is said first: the space’s payouts, by who can set them up', () => {
    const { price } = show(
      { once: 5000, monthly: 1200, yearly: 12_000 },
      { spacePayoutsReady: false, spacePayoutsOf: { you: false, name: 'Bo' } }
    );
    expect(words()).toContain('Only Bo can set them up.');
    expect(document.querySelector('a[href="/studio/monetisation"]')).toBeNull();
    press('Take that price off');
    expect(price()).toMatchObject({ once: 5000, monthly: null, yearly: null });
    expect(words()).not.toContain('Bo owns this space');
  });

  it('leads the owner to the space’s payouts', () => {
    show(
      { monthly: 1200, yearly: 12_000 },
      { spacePayoutsReady: false, spacePayoutsOf: { you: true } }
    );
    expect(words()).toContain('The space’s payouts aren’t set up.');
    expect(
      document.querySelector('a[href="/studio/monetisation"]')?.textContent
    ).toBe('Set them up');
  });

  it('is a maker who isn’t on the team any more, with nothing to press', () => {
    show(
      { once: 5000 },
      {
        makerIsHere: false,
        payoutsReady: false,
        payoutsOf: { you: false, name: 'Ana' },
      }
    );
    const notes = [...document.querySelectorAll('.price__note')];
    expect(notes).toHaveLength(1);
    expect(notes[0]?.textContent).toContain('Ana made this portal');
    expect(notes[0]?.querySelector('a, button')).toBeNull();
  });
});

describe('a membership', () => {
  it('starts with the dearest alone, and comes back as it was', () => {
    const { price } = show();
    turn(MEMBERS);
    expect(price().memberships).toEqual(['c']);
    expect(words()).not.toContain('leaves this portal out');
    tick('Marrow member');
    turn(MEMBERS);
    expect(price().memberships).toEqual([]);
    turn(MEMBERS);
    expect([...price().memberships].sort()).toEqual(['c', 'm']);
  });

  it('can be changed for another: the list stays when none is ticked', () => {
    const { price } = show({ memberships: ['c'] });
    tick('Marrow circle');
    expect(price().memberships).toEqual([]);
    expect(isOn(MEMBERS)).toBe(true);
    expect(way(MEMBERS).textContent).toContain('Tick the ones that include it');
    tick('Marrow member');
    expect(price().memberships).toEqual(['m']);
    expect(words()).not.toContain('Tick the ones');
    turn(MEMBERS);
    expect(isOn(MEMBERS)).toBe(false);
    expect(way(MEMBERS).querySelector('button.tier')).toBeNull();
  });

  it('that costs more and leaves it out is told of, and put right by a press', () => {
    const { price } = show({ memberships: ['m'] });
    expect(words()).toContain(
      'Marrow circle leaves this portal out, and Marrow member includes it.'
    );
    press('Include it in Marrow circle');
    expect([...price().memberships].sort()).toEqual(['c', 'm']);
    expect(words()).not.toContain('leaves this portal out');
  });

  it('nobody can take any more is kept for those who pay for it', () => {
    const { price } = show(
      { memberships: ['o', 'c'] },
      { memberships: [OLD, MEMBER, CIRCLE] }
    );
    const KEPT = 'It is also in one membership you no longer sell';
    expect(way(MEMBERS).textContent).not.toContain('Founders');
    expect(words()).toContain(KEPT);
    tick('Marrow member');
    expect([...price().memberships].sort()).toEqual(['c', 'm', 'o']);
    turn(MEMBERS);
    expect(price().memberships).toEqual(['o']);
    expect([isOn(MEMBERS), words().includes(KEPT)]).toEqual([false, true]);
    turn(MEMBERS);
    expect([...price().memberships].sort()).toEqual(['c', 'm', 'o']);
  });

  it('that was deleted is not spoken of, and goes at the next change', () => {
    const { price } = show({ memberships: ['gone'] });
    expect(isOn(MEMBERS)).toBe(false);
    expect(words()).not.toContain('no longer sell');
    turn(MEMBERS);
    expect(price().memberships).toEqual(['c']);
  });

  it('the live portal had, and that is gone since, does not come back', () => {
    const { price } = show({}, liveAt({ memberships: ['gone'] }));
    turn(MEMBERS);
    expect(price().memberships).toEqual(['c']);
  });

  it('there is none of: it says so and leads to where one is made', () => {
    show({}, { memberships: [] });
    expect(way(MEMBERS).querySelector('[role=switch]')).toBeNull();
    expect(way(MEMBERS).textContent).toContain('You have no memberships yet.');
    expect(way(MEMBERS).querySelector('a')?.getAttribute('href')).toBe(
      '/studio/monetisation'
    );
  });

  it('that makes buying it pointless is worth knowing', () => {
    show({ once: 74_800, memberships: ['m', 'c'] });
    expect(words()).toContain(
      'Worth knowing. Marrow member opens this for £4.99 a month, and it costs £748 to own.'
    );
    // Only one that opens it counts.
    tick('Marrow member');
    expect(words()).toContain('Worth knowing. Marrow circle opens this');
  });
});

describe('a creator’s own words for a way to pay', () => {
  const own = (title: string) =>
    [...document.querySelectorAll('details')].find((d) =>
      d.querySelector('summary')?.textContent?.startsWith(title)
    );
  const areaIn = (title: string, label: string) => {
    const root = own(title);
    const named = [...(root?.querySelectorAll('label') ?? [])].find(
      (l) => l.textContent?.trim() === label
    );
    return document.getElementById(
      named?.htmlFor ?? ''
    ) as unknown as HTMLTextAreaElement;
  };
  const write = (area: HTMLTextAreaElement, text: string) => {
    area.value = text;
    area.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
  };

  it('stand beside its price; an empty box shows what we say', () => {
    const { desk } = show({ once: 4900, monthly: 900, yearly: 9000 });
    const name = areaIn('Your own words for it', 'What it is called');
    expect(name.placeholder).toBe('Own Ash');
    expect(own('Your own words for a month')?.textContent).toContain(
      'We say: This course only, Cancel anytime.'
    );
    write(name, 'Walk with me');
    write(areaIn('Your own words for a year', 'A line about it'), 'All year');
    expect(desk.doc.payWords.ways).toEqual({
      purchase: { name: 'Walk with me', line: '', points: [] },
      'subscription-annual': { name: '', line: 'All year', points: [] },
    });
    // Emptied, it is ours again, and no way of theirs is left.
    write(areaIn('Your own words for it', 'What it is called'), '');
    expect(Object.keys(desk.doc.payWords.ways)).toEqual([
      'subscription-annual',
    ]);
  });

  it('are there for each membership that is ticked, by its name', () => {
    show({ memberships: ['c'] });
    expect(own('Your own words for Marrow circle')).toBeDefined();
    expect(own('Your own words for Marrow member')).toBeUndefined();
  });

  it('recommend one, or leave it to us and say which that is', () => {
    const { desk } = show({ once: 4900, memberships: ['m'] });
    const choices = () =>
      [...document.querySelectorAll<HTMLInputElement>('fieldset label')].map(
        (l) =>
          `${l.textContent?.replace(/\s+/g, ' ').trim()}${l.querySelector('input')?.checked ? ' *' : ''}`
      );
    expect(choices()).toEqual([
      'Leave it to us. Now it is Marrow member *',
      'Own Ash £49 one-off',
      'Marrow member £4.99 per month',
    ]);
    document.querySelectorAll<HTMLInputElement>('fieldset input')[1]?.click();
    flushSync();
    expect(desk.doc.payWords.best).toBe('purchase');
    turn(ONCE);
    // One way is left: nothing to choose between, and the choice is kept.
    expect(document.querySelector('fieldset')).toBeNull();
    expect(desk.doc.payWords.best).toBe('purchase');
  });

  it('are not asked for while there is no way to pay', () => {
    show();
    expect(words()).not.toContain('Where people pay');
    expect(document.querySelector('details')).toBeNull();
  });
});
