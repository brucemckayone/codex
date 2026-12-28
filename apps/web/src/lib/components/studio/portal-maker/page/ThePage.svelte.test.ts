/**
 * The page's own step, with a real draft: its parts and their switches, the
 * boxes of each, the lists in them, and what only today's page asks. And how
 * the page looks, where it is chosen.
 */
import type { OpenPortal, PortalDoc } from '@codex/shared-types';
import { DEFAULT_PORTAL_PAGE, LOOK_KEY } from '@codex/validation/pure';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$lib/portals/engraving/draw-cover', () => ({ drawCover: vi.fn() }));
vi.mock(
  '$lib/components/studio/media-library/MediaPickerDialog.svelte',
  async () => ({ default: (await import('./FilmStub.test.svelte')).default })
);

import { blankPortal } from '$lib/portal-maker/blank';
import { createMaker, type Maker } from '$lib/portal-maker/maker.svelte';
import { freshStage } from '$lib/portal-maker/path';
import HowItLooks from './HowItLooks.svelte';
import ThePage from './ThePage.svelte';

type Step = ReturnType<typeof mount> & {
  open(part: string): Promise<void>;
  reveal(part: string): void;
};
let component: Step | null = null;
let maker: Maker | null = null;
let portal = 0;
let wide = true;

beforeEach(() => {
  localStorage.clear();
  wide = true;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce') || wide,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  maker?.dispose();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const DRAWN = {
  id: 'o1',
  name: 'MARROW',
  slug: 'of-blood-and-bones',
  brandFineTune: { tokenOverrides: JSON.stringify({ [LOOK_KEY]: 'drawn' }) },
};
const OTHER = { id: 'o2', name: 'Bakery', slug: 'bakery' };
const stages = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    ...freshStage(`S${i + 1}`),
    id: `s${i}`,
  }));

function make(doc: Partial<PortalDoc>, org: object, server: object = {}) {
  portal += 1;
  const made = createMaker(
    {
      id: `p${portal}`,
      state: 'draft',
      pageUp: false,
      slug: 'ash',
      onFront: false,
      rev: 1,
      draft: { ...blankPortal('Ash'), ...doc },
      live: null,
      pictures: {},
      pieces: {},
      inside: { bought: 0, given: 0, monthly: 0, members: 0 },
      memberships: [],
      payoutsReady: true,
      payoutsOf: { you: true },
      makerIsHere: true,
      spacePayoutsReady: true,
      spacePayoutsOf: { you: true },
      lastPlan: null,
      liveRev: 'l1',
      payers: { monthly: 0, yearly: 0 },
      plansReady: true,
      fee: null,
      from: 'maker',
      films: {},
      oldParts: null,
      oldLine: null,
    } satisfies OpenPortal,
    org as never,
    {
      save: vi.fn(async () => ({ ok: true, rev: 2, savedAt: '' })),
      ...server,
    } as never
  );
  maker = made;
  return made;
}
function show(doc: Partial<PortalDoc> = {}, org: object = DRAWN, server = {}) {
  const made = make(doc, org, server);
  const on = {
    onsee: vi.fn(),
    onshow: vi.fn(),
    onwrite: vi.fn(),
    onlook: vi.fn(),
  };
  const props = $state({ maker: made, at: 'start', ...on });
  component = mount(ThePage, { target: document.body, props }) as never;
  flushSync();
  return { ...on, props, desk: made.desk, doc: () => made.desk.doc };
}

const settle = async () => {
  await new Promise((r) => setTimeout(r));
  flushSync();
};
const text = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const parts = () =>
  [...document.querySelectorAll('.page__parts li')].map((li) => {
    const on = li.querySelector('[role=switch]')?.getAttribute('aria-checked');
    return `${text(li.querySelector('.part button'))}${on ? ` [${on === 'true' ? 'on' : 'off'}]` : ''}`;
  });
const part = (name: string) =>
  [
    ...document.querySelectorAll<HTMLElement>('.part button[aria-expanded]'),
  ].find((b) => text(b).startsWith(name)) as HTMLElement;
const press = async (what: HTMLElement | null | undefined) => {
  what?.click();
  await settle();
};
const button = (label: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find(
    (b) => (b.getAttribute('aria-label') ?? text(b)) === label
  );
const switchOf = (name: string) => button(`Show “${name}” on the page`);
const box = (label: string, n = 0) => {
  const own = [...document.querySelectorAll('label')].filter(
    (l) => text(l) === label
  )[n];
  return document.getElementById(own?.htmlFor ?? '') as HTMLTextAreaElement;
};
const type = (at: HTMLTextAreaElement, words: string) => {
  at.value = words;
  at.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
};
const enter = async (at: HTMLElement) => {
  at.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    })
  );
  await settle();
};
const labels = () =>
  [...document.querySelectorAll('[data-words] label')].map(text);
const said = () => text(document.body);

describe('the parts of the page', () => {
  it('are in a visitor’s order, and say what isn’t shown', () => {
    show({ forYou: 'You', stages: stages(2), off: ['faq'] });
    expect(parts()).toEqual([
      'The opening',
      'Why someone would come [on]',
      'Stage I, S1',
      'Stage II, S2',
      'Who leads it Not written, so not shown [on]',
      'What people said Not written, so not shown [on]',
      'The way in',
      'Questions [off]',
    ]);
  });

  it('open with a press, one at a time, and the page goes there', async () => {
    const { onsee } = show();
    await press(part('Who leads it'));
    expect(labels()).toEqual([
      'Their name',
      'What they do',
      'A few words from them',
    ]);
    await press(part('Why someone'));
    expect(labels()).toEqual(['Who it is for', 'What to have ready']);
    await press(part('Why someone'));
    expect(labels()).toEqual([]);
    expect(onsee.mock.calls).toEqual([['guide'], ['why']]);
  });

  it('the one in view is marked, and the mark goes with the page', async () => {
    const { props } = show();
    const marked = () =>
      [...document.querySelectorAll('.part [aria-current]')].map(text);
    const seen = () =>
      text(document.querySelector('.page__parts [data-at] button'));
    expect(marked()).toEqual(['The opening']);
    expect(seen()).toBe('The opening');
    props.at = 'guide';
    flushSync();
    expect(marked()).toEqual(['Who leads it Not written, so not shown']);
    expect(seen()).toContain('Who leads it');
  });

  it('are left off and put back, with their words kept', async () => {
    const { doc, onsee } = show({ forYou: 'You' });
    await press(switchOf('Why someone would come'));
    expect([doc().off, doc().forYou]).toEqual([['why'], 'You']);
    expect(onsee).toHaveBeenLastCalledWith('start');
    // Its words can still be written. The page has no such part to go to.
    onsee.mockClear();
    await press(part('Why someone'));
    expect(said()).toContain('Left off the page. Your words are kept.');
    expect(onsee).not.toHaveBeenCalled();
    await press(switchOf('Why someone would come'));
    expect(doc().off).toEqual([]);
    expect(onsee).toHaveBeenLastCalledWith('why');
  });

  it('lead to where their words are, when that is on another step', async () => {
    const { onwrite } = show({ stages: stages(1) });
    for (const name of ['The opening', 'Stage I', 'The way in']) {
      await press(part(name));
      await press(button('Go there'));
    }
    expect(onwrite.mock.calls).toEqual([['start'], ['stage-1'], ['price']]);
  });

  it('open from a press on the page, with the cursor in the first box', async () => {
    show();
    await component?.open('after');
    flushSync();
    expect(document.activeElement).toBe(box('Who it is for'));
    await component?.open('whole');
    expect(labels()).toEqual(['Who it is for', 'What to have ready']);
  });

  it('come into view with their first words, and are not gone to again for the next', async () => {
    const { onsee, doc } = show();
    await press(part('Questions'));
    await press(button('Add a question'));
    onsee.mockClear();
    const question = box('A question people ask');
    question.focus();
    type(question, 'How long?');
    expect(onsee).not.toHaveBeenCalled();
    await settle();
    expect(onsee.mock.calls).toEqual([['faq']]);
    type(question, 'How long is it?');
    await settle();
    expect(onsee).toHaveBeenCalledTimes(1);
    // Emptied and begun again with the cursor on the page: it stays put.
    question.blur();
    for (const words of ['', 'Alone?']) {
      maker?.desk.edit((d) => {
        d.faq[0].question = words;
      });
      await settle();
      expect(text(part('Questions')).includes('Not written')).toBe(!words);
    }
    await settle();
    expect(doc().faq[0]?.question).toBe('Alone?');
    expect(onsee).toHaveBeenCalledTimes(1);
  });

  it('open where a text is written on the page itself, and the cursor stays there', async () => {
    show();
    const before = document.activeElement;
    component?.reveal('after');
    await settle();
    expect(labels()).toEqual(['Who it is for', 'What to have ready']);
    expect(document.activeElement).toBe(before);
    // A part nobody writes closes nothing.
    component?.reveal('whole');
    await settle();
    expect(labels()).toEqual(['Who it is for', 'What to have ready']);
  });
});

describe('the words', () => {
  it('go into the draft, all that is typed in one box as one step back', async () => {
    const { doc, desk } = show();
    await press(part('Who leads it'));
    type(box('Their name'), 'N');
    type(box('Their name'), 'Nell');
    type(box('A few words from them'), 'Come');
    expect(doc().guide).toMatchObject({ name: 'Nell', words: 'Come' });
    expect(parts()[2]).toBe('Who leads it [on]');
    desk.undo();
    desk.undo();
    expect(doc().guide.name).toBe('');
  });

  it('that are our own say so, and can be taken off', async () => {
    const guide = { name: 'Nell', role: '', words: 'Ours.', picture: null };
    const { doc } = show({ forYou: 'Ours.', guide, ours: ['Ours.'] });
    for (const name of ['Why someone', 'Who leads it']) {
      await press(part(name));
      expect(said()).toContain('Our words');
      await press(button('Take them off'));
    }
    expect([doc().forYou, doc().guide.words]).toEqual(['', '']);
  });

  it('in a list are added to with Enter, and never past the most', async () => {
    const { doc } = show();
    await press(part('Why someone'));
    await press(button('Add one'));
    type(box('What will be different'), 'Rested');
    expect(document.activeElement).toBe(box('What will be different'));
    await enter(box('What will be different'));
    expect(doc().after).toEqual(['Rested', '']);
    expect(document.activeElement).toBe(box('What will be different', 1));
    // Enter in an empty one begins no other.
    await enter(box('What will be different', 1));
    expect(doc().after).toHaveLength(2);
    for (const n of [1, 2, 3, 4, 5]) {
      type(box('What will be different', n), `L${n}`);
      await enter(box('What will be different', n));
    }
    expect(doc().after).toHaveLength(6);
    expect(button('Add one')?.hasAttribute('disabled') ?? true).toBe(true);
  });

  it('of a new row can be typed at once: the cursor is there before the press is over', async () => {
    show();
    await press(part('What people said'));
    const add = button('Add what somebody said') as HTMLButtonElement;
    add.click();
    expect(document.activeElement).toBe(box('What they said'));
  });

  it('in rows are carried and taken out whole', async () => {
    const { doc } = show({
      faq: [
        { question: 'A?', answer: 'a' },
        { question: 'B?', answer: 'b' },
        { question: 'C?', answer: 'c' },
      ],
    });
    await press(part('Questions'));
    type(box('What you tell them', 1), 'bb');
    const grip = document.querySelector<HTMLElement>(
      '[data-words] ol li button'
    );
    grip?.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      })
    );
    await settle();
    expect(doc().faq).toEqual([
      { question: 'B?', answer: 'bb' },
      { question: 'A?', answer: 'a' },
      { question: 'C?', answer: 'c' },
    ]);
    const out = [
      ...document.querySelectorAll<HTMLElement>('[data-words] ol button'),
    ].at(-1);
    await press(out);
    expect(doc().faq.map(({ question }) => question)).toEqual(['B?', 'A?']);
  });

  it('of the guide have a photograph with them, kept as the guide’s', async () => {
    const keepPicture = vi.fn(async () => ({
      ok: true,
      picture: { key: 'k', w: 1, h: 1, address: 'https://x/k.webp' },
    }));
    const { doc } = show({}, DRAWN, { keepPicture });
    const file = new File(['x'], 'nell.jpg', { type: 'image/jpeg' });
    await maker?.stagePictures.choose('guide', file);
    expect(keepPicture).toHaveBeenCalledWith(expect.anything(), 'guide');
    expect(doc().guide.picture).toEqual({ key: 'k', w: 1, h: 1 });
    await press(part('Who leads it'));
    expect(button('Change the picture for the guide')).toBeTruthy();
    await press(button('Take it off'));
    expect(doc().guide.picture).toBeNull();
  });

  it('this page has no place for are kept, and can still be written', async () => {
    const { doc } = show({ needs: 'A candle' }, OTHER);
    expect(document.querySelector('details')?.open).toBe(true);
    expect(said()).toContain('Not shown on this page');
    type(box('What to have ready'), 'A quiet room');
    expect(doc().needs).toBe('A quiet room');
  });

  it('of what to have ready are with who it is for, where the page says it', async () => {
    const { doc } = show();
    await component?.open('why');
    flushSync();
    type(box('What to have ready'), 'A candle');
    expect(doc().needs).toBe('A candle');
    expect(said()).not.toContain('Not shown on this page');
  });

  it('it has no place for are not asked for when there are none', () => {
    show({}, OTHER);
    expect(said()).not.toContain('Not shown on this page');
  });

  it('of a stage that it has no place for are the path’s to speak of', () => {
    show({ stages: stages(7).map((s) => ({ ...s, about: 'More' })) }, OTHER);
    expect(said()).not.toContain('Not shown on this page');
  });
});

describe('today’s page', () => {
  it('asks its own questions where they belong, and keeps them as its own', async () => {
    const { doc, desk } = show({}, OTHER);
    await press(part('The opening'));
    for (const words of ['A', 'A j', 'A jo', 'A journey'])
      type(box('A few words above its name'), words);
    desk.undo();
    expect(doc().choices).toEqual({});
    desk.redo();
    await press(part('What they will feel'));
    await press(button('Add a line'));
    type(box('In a few words'), 'Lighter');
    type(box('More about it'), 'As if put down');
    await press(switchOf('What they will feel'));
    expect(doc().choices).toEqual({
      today: {
        over: 'A journey',
        feels: [{ title: 'Lighter', line: 'As if put down' }],
        feel: false,
      },
    });
    expect(doc().off).toEqual([]);
  });

  it('has its look asked for where that is chosen, and nothing to choose between', async () => {
    const { onlook } = show({ choices: { today: { world: 'mist' } } }, OTHER);
    expect(text(document.querySelector('.page__look'))).toBe(
      'How the page looksYour page, Mist Change'
    );
    await press(button('Change'));
    expect(onlook).toHaveBeenCalledTimes(1);
  });

  it('doesn’t show the guide’s photograph: it is kept', () => {
    show(
      {
        guide: {
          name: 'N',
          role: '',
          words: '',
          picture: { key: 'k', w: 1, h: 1 },
        },
      },
      OTHER
    );
    expect(document.querySelector('details')?.textContent).toContain(
      'Their photograph'
    );
  });
});

describe('on a phone', () => {
  it('the parts are a row, and the open one has its switch with its boxes', async () => {
    wide = false;
    const { doc } = show();
    expect(document.querySelectorAll('[role=switch]')).toHaveLength(0);
    await press(part('Who leads it'));
    expect(document.querySelector('.page__parts [data-words]')).toBeNull();
    expect(labels()[0]).toBe('Their name');
    await press(switchOf('Who leads it'));
    expect(doc().off).toEqual(['guide']);
  });

  it('the page is a press away from the boxes over it', async () => {
    wide = false;
    const { onsee, onshow } = show();
    await press(part('Who leads it'));
    onsee.mockClear();
    await press(button('See it on the page'));
    expect(onsee).toHaveBeenCalledWith('guide');
    expect(onshow).toHaveBeenCalledTimes(1);
    // Left off, it is nowhere to be seen.
    await press(switchOf('Who leads it'));
    expect(button('See it on the page')).toBeUndefined();
  });

  it('what is kept for another page is folded, so the page comes next', () => {
    wide = false;
    show({ needs: 'A candle' }, OTHER);
    const kept = document.querySelector('details');
    expect(text(kept?.querySelector('summary'))).toBe('Not shown on this page');
    expect(kept?.open).toBe(false);
    expect(said()).not.toContain('Stages, lengths and prices');
  });
});

describe('how the page looks', () => {
  function look(doc: Partial<PortalDoc> = {}, org: object = DRAWN) {
    const made = make(doc, org);
    const props = $state({
      get doc() {
        return made.desk.doc;
      },
      get page() {
        return made.shown.page;
      },
      edit: made.desk.edit,
    });
    component = mount(HowItLooks, { target: document.body, props }) as never;
    flushSync();
    return made.desk;
  }
  const pages = () =>
    [...document.querySelectorAll<HTMLInputElement>('.look__all input')].map(
      (i) => `${i.value}${i.checked ? ' *' : ''}`
    );

  it('is the space’s first until another is chosen, and one undo takes it back', async () => {
    const desk = look();
    expect(said()).toContain('The gathering');
    await press(button('Choose another'));
    expect(pages()).toEqual([
      'gathering *',
      'through',
      'light',
      'touch',
      'around',
    ]);
    expect((document.activeElement as HTMLInputElement).value).toBe(
      DEFAULT_PORTAL_PAGE
    );
    await press(document.querySelector<HTMLElement>('input[value=light]'));
    expect(desk.doc.page).toBe('light');
    expect(pages()).toContain('light *');
    await press(button('Done choosing'));
    expect(said()).toContain('One light');
    expect(document.activeElement).toBe(button('Choose another'));
    desk.undo();
    flushSync();
    expect(said()).toContain('Every practice is a line');
  });

  it('says what a page suits before it is chosen', async () => {
    look({ needs: 'A candle', stages: stages(1), page: 'through' });
    expect(said()).toContain('This page suits 2 to 12 stages. Yours has 1.');
    await press(button('Choose another'));
    const light = document
      .querySelector('input[value=light]')
      ?.closest('label');
    expect(text(light)).not.toContain('suits');
    // Each of them shows all there is to write.
    expect(said()).not.toContain('Doesn’t show');
  });

  it('asks what only that page asks', async () => {
    const desk = look({ page: 'through' });
    const worlds = () =>
      [...document.querySelectorAll<HTMLInputElement>('fieldset input')].map(
        (i) => `${text(i.closest('label'))}${i.checked ? ' *' : ''}`
      );
    expect(worlds()).toEqual([
      'Water on the floor *',
      'Mist along the floor',
      'Each room a step lower',
      'Night, with a growing moon',
    ]);
    const pictures = [...document.querySelectorAll('fieldset img')];
    expect(new Set(pictures.map((i) => i.getAttribute('src'))).size).toBe(4);
    await press(
      document.querySelector<HTMLElement>('fieldset input[value=night]')
    );
    expect(desk.doc.choices).toEqual({ through: { world: 'night' } });
    expect(maker?.shown.world).toBe('night');
    desk.edit((d) => {
      d.page = 'light';
    });
    flushSync();
    expect(worlds()).toEqual([]);
    expect(maker?.shown.world).toBe('');
  });

  it('says so when the page that was chosen is still being made', () => {
    look({ page: 'letters' });
    expect(said()).toContain('You chose a page that is still being made');
  });

  it('of a space with one page is only its questions', () => {
    look({}, OTHER);
    expect(button('Choose another')).toBeUndefined();
    expect(said()).toContain(
      'What light is behind it? None Mist Depths Water Night'
    );
    expect(document.querySelector('fieldset img')).toBeNull();
    expect(said()).toContain('My picture has its own lettering');
  });
});
