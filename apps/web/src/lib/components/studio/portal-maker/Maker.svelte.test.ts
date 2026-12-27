/** The steps and the page beside them, joined: where a press on the page leads, and what stays. */
import type { OpenPortal } from '@codex/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const goto = vi.hoisted(() => vi.fn());
vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/state', () => ({
  page: { url: new URL('https://marrow.example/studio/portals/p1/about') },
}));
const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  add: vi.fn(),
}));
vi.mock('$lib/components/ui/Toast/toast-store', () => ({ toast: toasts }));
const line = vi.hoisted(() => ({
  show: vi.fn(),
  go: vi.fn(),
  write: vi.fn(),
  lost: vi.fn(),
  stop: vi.fn(),
}));
const wire = vi.hoisted(() => ({ hear: (_: object) => {} }));
vi.mock('$lib/portal-maker/page-talk', async (original) => ({
  ...(await original<typeof import('$lib/portal-maker/page-talk')>()),
  talkToPage: (_: unknown, hear: (message: object) => void) => {
    wire.hear = hear;
    return line;
  },
}));
vi.mock(
  '$lib/components/studio/media-library/MediaPickerDialog.svelte',
  () => ({ default: () => {} })
);
vi.mock('$lib/portals/engraving/draw-cover', () => ({ drawCover: vi.fn() }));

import { blankPortal } from '$lib/portal-maker/blank';
import {
  createMaker,
  type Maker as Made,
} from '$lib/portal-maker/maker.svelte';
import { freshStage } from '$lib/portal-maker/path';
import Maker from './Maker.svelte';

let component: ReturnType<typeof mount> | null = null;
let maker: Made;
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  maker.dispose();
  document.body.innerHTML = '';
});

function show(over: Partial<OpenPortal> = {}, server = {}) {
  maker = createMaker(
    {
      id: 'p1',
      state: 'draft',
      pageUp: false,
      slug: 'ash',
      onFront: false,
      rev: 1,
      draft: blankPortal('Ash'),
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
      ...over,
    },
    { id: 'o', name: 'MARROW', slug: 'of-blood-and-bones' },
    server as never
  );
  const props = $state({
    maker,
    step: 'about',
    oncopy: vi.fn(),
  });
  component = mount(Maker, { target: document.body, props: props as never });
  flushSync();
  return props;
}
const pressed = (part: string) => {
  wire.hear({ say: 'pressed', part });
  flushSync();
};
const boxes = () => document.querySelectorAll('textarea');

describe('a press on the page', () => {
  it('goes to where it is written: here, or on another step', () => {
    show();
    pressed('title');
    expect(document.activeElement).toBe(boxes()[0]);
    pressed('start');
    expect(document.activeElement).toBe(boxes()[1]);
    expect(goto).not.toHaveBeenCalled();
    pressed('price');
    expect(goto).toHaveBeenCalledWith('/studio/portals/p1/price');
  });

  it('opens its part on the page’s own step, and once there leads nowhere else', async () => {
    const props = show();
    goto.mockImplementation(async () => {
      props.step = 'page';
    });
    pressed('voices');
    const open = () =>
      document.querySelector('.part [aria-expanded=true]')?.textContent?.trim();
    await vi.waitFor(() => expect(open()).toContain('What people said'));
    expect(goto.mock.calls).toEqual([['/studio/portals/p1/page']]);
    // Every part is here. The step its words are on is a press away.
    for (const [part, name] of [
      ['price', 'The way in'],
      ['title', 'The opening'],
    ]) {
      pressed(part);
      await vi.waitFor(() => expect(open()).toContain(name));
    }
    expect(goto).toHaveBeenCalledTimes(1);
  });

  it('on a stage opens the path, and that stage on it', async () => {
    const props = show();
    maker.desk.edit((doc) => {
      doc.stages = ['A', 'B'].map((name) => ({
        ...freshStage(name),
        id: name,
      }));
    });
    Element.prototype.scrollIntoView = vi.fn();
    // The step changes as the address does.
    goto.mockImplementation(async () => {
      props.step = 'path';
    });
    pressed('stage-2');
    const b = () => document.querySelector<HTMLElement>('[data-stage=B]');
    await vi.waitFor(() => expect(b()?.dataset.open).toBe(''));
    expect(goto).toHaveBeenCalledWith('/studio/portals/p1/path');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(b()?.querySelector('textarea'))
    );
    // And the stage that is worked on is the one the page shows.
    expect(line.go).toHaveBeenLastCalledWith('stage-2');
  });
});

describe('the people', () => {
  function open() {
    const [a, b, c] = ['A', 'B', 'C'].map((name) => ({
      ...freshStage(name),
      id: name,
    }));
    const props = show(
      {
        state: 'live',
        live: { ...blankPortal('Ash'), stages: [a, b, c] },
        // One has moved up since it was published, and one is out.
        draft: { ...blankPortal('Ash and salt'), stages: [b, a] },
        inside: { bought: 3, given: 0, monthly: 0, members: 0 },
      },
      { readPeople: () => new Promise(() => {}) }
    );
    Element.prototype.scrollIntoView = vi.fn();
    const title = () => line.show.mock.lastCall?.[0].input.course.title;
    expect(title()).toBe('Ash and salt');
    // From another place on the page than the one it is brought to.
    for (const step of ['price', 'people']) {
      props.step = step;
      flushSync();
    }
    goto.mockImplementation(async () => {
      props.step = 'path';
    });
    return { props, title };
  }

  it('are shown beside the page as visitors have it, and the draft comes back after', () => {
    const { props, title } = open();
    expect(title()).toBe('Ash');
    expect(line.go).toHaveBeenLastCalledWith('start');
    props.step = 'price';
    flushSync();
    expect(title()).toBe('Ash and salt');
  });

  it.each([
    [
      'their own line',
      () =>
        document
          .querySelector<HTMLElement>('[aria-label="B: open it on the path"]')
          ?.click(),
    ],
    // On that page it is the second. In the draft it is the first.
    ['the page beside them', () => pressed('stage-2')],
  ])('lead to a stage from %s, where it stands in the draft', async (_, press) => {
    open();
    press();
    await vi.waitFor(() =>
      expect(
        document.activeElement?.closest<HTMLElement>('[data-stage]')?.dataset
          .stage
      ).toBe('B')
    );
    expect(goto).toHaveBeenCalledWith('/studio/portals/p1/path');
  });

  it('lead nowhere from a stage that is out of the draft', () => {
    open();
    goto.mockClear();
    pressed('stage-3');
    expect(goto).not.toHaveBeenCalled();
  });
});

describe('a step', () => {
  it('opens the page at its own part, and typing never moves it', () => {
    const props = show();
    expect(line.go).toHaveBeenLastCalledWith('start');
    line.go.mockClear();
    maker.desk.edit((doc) => {
      doc.title = 'Ash and salt';
    });
    flushSync();
    expect(line.go).not.toHaveBeenCalled();
    expect(line.show.mock.lastCall?.[0].input.course.title).toBe(
      'Ash and salt'
    );
    props.step = 'path';
    flushSync();
    expect(line.go).toHaveBeenLastCalledWith('stage-1');
    line.go.mockClear();
    props.step = 'page';
    flushSync();
    expect(line.go).not.toHaveBeenCalled();
  });

  it('keeps what was written on the one before', () => {
    const props = show();
    const [name] = boxes();
    if (name) name.value = 'Salt';
    name?.dispatchEvent(new Event('input', { bubbles: true }));
    props.step = 'path';
    flushSync();
    props.step = 'about';
    flushSync();
    expect(boxes()[0]?.value).toBe('Salt');
    expect(document.querySelector('.maker h1')?.textContent).toBe('Salt');
  });
});

describe('writing on the page', () => {
  const given = () => line.show.mock.lastCall?.[0];
  const say = (message: object) => {
    wire.hear(message);
    flushSync();
  };
  const FAQ = ['', 'How long?', '', 'Alone?'];
  const start = (step: string) => {
    const props = show({
      draft: {
        ...blankPortal('Ash'),
        page: 'through',
        faq: FAQ.map((question) => ({ question, answer: 'Yes' })),
      },
    });
    props.step = step;
    flushSync();
    return props;
  };

  it('is for the page’s own step, and what is sent can cross to it', () => {
    const props = start('about');
    expect(given().words).toBeUndefined();
    props.step = 'page';
    flushSync();
    expect(given().words['faq.1.question'].text).toBe('How long?');
    // A window takes only what can be copied.
    expect(() => structuredClone(given())).not.toThrow();
    props.step = 'price';
    flushSync();
    expect(given().words).toBeUndefined();
  });

  it('goes into the draft at its own place, and the page has it back', () => {
    start('page');
    say({ say: 'writing', key: 'faq.3.question' });
    say({ say: 'wrote', key: 'faq.3.question', text: 'With others?' });
    expect(maker.desk.doc.faq.map(({ question }) => question)).toEqual([
      '',
      'How long?',
      '',
      'With others?',
    ]);
    expect(given().words['faq.3.question'].text).toBe('With others?');
    // One step back is all that was typed there, not a letter.
    say({ say: 'wrote', key: 'faq.3.question', text: 'With others, here?' });
    maker.desk.undo();
    flushSync();
    expect(maker.desk.doc.faq[3]?.question).toBe('Alone?');
  });

  it('opens its boxes beside the page on a computer, and leaves a phone where it is', () => {
    const open = () =>
      document.querySelector('.part [aria-expanded=true]')?.textContent?.trim();
    const media = (wide: boolean) =>
      vi.stubGlobal('matchMedia', () => ({
        matches: wide,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
    for (const wide of [false, true]) {
      media(wide);
      start('page');
      say({ say: 'writing', key: 'faq.1.question' });
      expect(open()?.includes('Questions') ?? false).toBe(wide);
      expect(document.activeElement).toBe(document.body);
      if (component) unmount(component);
      component = null;
    }
    vi.unstubAllGlobals();
  });

  it('keeps an emptied text’s place on the page until the cursor has left it', () => {
    start('page');
    const onPage = () => JSON.stringify(given().input);
    const asked = given().words.line.ask;
    say({ say: 'writing', key: 'line' });
    expect(onPage()).toContain(asked);
    expect(maker.desk.doc.line).toBe('');
    say({ say: 'writing', key: null });
    expect(onPage()).not.toContain(asked);
  });
});

describe('the name over the page', () => {
  const over = () => document.querySelector('.beside__top p')?.textContent;
  const at = (part: string) => {
    wire.hear({ say: 'at', part });
    flushSync();
  };

  it('goes with the page as it is read, and with a stage’s new name', () => {
    show({
      draft: { ...blankPortal('Ash'), stages: [freshStage('The gate')] },
    });
    expect(over()).toBe('The opening');
    at('stage-1');
    expect(over()).toBe('Stage I, The gate');
    maker.desk.edit((doc) => {
      doc.stages[0].name = 'The door';
    });
    flushSync();
    expect(over()).toBe('Stage I, The door');
    at('price');
    expect(over()).toBe('The way in');
    // The page's own end, which nobody writes: the name before it stays.
    at('end');
    expect(over()).toBe('The way in');
  });

  it('is of the part that was asked for, not of those on the way, until somebody reads on', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const props = show({
      draft: {
        ...blankPortal('Ash'),
        stages: [freshStage('The gate'), freshStage('The sea')],
      },
    });
    props.step = 'page';
    flushSync();
    const part = (name: string) =>
      [...document.querySelectorAll<HTMLElement>('.part button')]
        .find((b) => b.textContent?.includes(name))
        ?.click();
    part('Questions');
    flushSync();
    expect(line.go).toHaveBeenLastCalledWith('faq');
    expect(over()).toBe('Questions');
    for (const passed of ['stage-1', 'price', 'whole']) at(passed);
    expect(over()).toBe('Questions');
    // It is there, and they read on.
    at('faq');
    at('price');
    expect(over()).toBe('The way in');
    // One it never says it has reached holds the name for a moment only.
    part('Who leads it');
    at('whole');
    at('stage-1');
    expect(over()).toBe('Who leads it');
    now.mockReturnValue(4001);
    at('stage-2');
    expect(over()).toBe('Stage II, The sea');
    now.mockRestore();
  });
});

describe('the portal as a whole', () => {
  const LIVE = {
    state: 'live' as const,
    pageUp: true,
    live: blankPortal('Ash'),
    draft: null,
  };
  const choose = async (word: string) => {
    document.querySelector<HTMLElement>('.row-actions-trigger')?.click();
    const item = () =>
      [
        ...document.querySelectorAll<HTMLElement>(
          '.row-actions-menu .dropdown-item'
        ),
      ].find((one) => one.textContent?.trim() === word);
    await vi.waitFor(() => expect(item()).toBeTruthy());
    item()?.click();
    flushSync();
  };
  const press = (word: string) => {
    const it = [...document.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === word
    );
    if (!it) throw new Error(`There is no "${word}"`);
    it.click();
  };

  it.each([
    ['Take it off sale', 'sale'],
    ['Delete', 'delete'],
  ])('“%s” in the menu leads to what it means, and does nothing yet', async (word, at) => {
    const whole = { sell: vi.fn(), remove: vi.fn() };
    const props = show(LIVE, { whole });
    await choose(word);
    expect(goto).toHaveBeenCalledWith(`/studio/portals/p1/publish#${at}`);
    expect(whole.sell).not.toHaveBeenCalled();
    expect(whole.remove).not.toHaveBeenCalled();
    props.step = 'publish';
    flushSync();
    expect(document.getElementById(at)).not.toBeNull();
  });

  it('goes on the landing page from the menu, and says how that ended', async () => {
    const say = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, onFront: true })
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    show(LIVE, { whole: { show: say } });
    await choose('Show it on your landing page');
    await vi.waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        'It’s on your landing page now.'
      )
    );
    expect(maker.onFront).toBe(true);
    await choose('Take it off your landing page');
    await vi.waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith(
        'We couldn’t tell whether that was done. Trying again is safe.'
      )
    );
  });

  it('is put right where it is written: the step, and the stage on it', async () => {
    const [a, b] = ['A', 'B'].map((name) => ({
      ...freshStage(name),
      id: name,
      practices: [{ content: `in ${name}`, tryIt: false }],
    }));
    const piece = (title: string, gone: boolean) => ({
      title,
      kind: 'audio' as const,
      minutes: 1,
      picture: null,
      published: true,
      leavesLibrary: false,
      portalsOnly: false,
      gone,
      left: false,
    });
    const props = show(
      {
        draft: { ...blankPortal('Ash'), stages: [a, b] },
        pieces: { 'in A': piece('Breath', false), 'in B': piece('Tide', true) },
      },
      { whole: {} }
    );
    Element.prototype.scrollIntoView = vi.fn();
    props.step = 'publish';
    flushSync();
    goto.mockImplementation(async () => {
      props.step = 'path';
    });
    [...document.querySelectorAll('.checks li')]
      .find((li) => li.textContent?.includes('Tide'))
      ?.querySelector('button')
      ?.click();
    await vi.waitFor(() =>
      expect(
        document.activeElement?.closest<HTMLElement>('[data-stage]')?.dataset
          .stage
      ).toBe('B')
    );
    expect(goto).toHaveBeenCalledWith('/studio/portals/p1/path');
  });

  it('shows the words of its old page, opened, from what is said before the first publish', async () => {
    const live = {
      ...blankPortal('Ash'),
      oldWords: [{ part: 'button' as const, title: false, text: 'Walk in' }],
    };
    const props = show(
      {
        ...LIVE,
        live,
        draft: { ...live, line: 'Ten nights' },
        from: 'oldPage',
        oldParts: ['hero'],
      },
      { whole: {} }
    );
    Element.prototype.scrollIntoView = vi.fn();
    props.step = 'publish';
    flushSync();
    goto.mockImplementation(async () => {
      props.step = 'page';
    });
    press('See them');
    await vi.waitFor(() =>
      expect(document.querySelector<HTMLDetailsElement>('.old')?.open).toBe(
        true
      )
    );
    expect(document.querySelector('.old')?.textContent).toContain('Walk in');
  });

  it('that is deleted leads back to the list, and its name is said', async () => {
    const props = show({}, { whole: { remove: async () => ({ ok: true }) } });
    props.step = 'publish';
    flushSync();
    press('Delete it');
    flushSync();
    press('Delete Ash for good');
    await vi.waitFor(() =>
      expect(goto).toHaveBeenCalledWith('/studio/portals')
    );
    expect(toasts.success).toHaveBeenCalledWith(expect.stringContaining('Ash'));
  });
});
