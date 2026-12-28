/**
 * Who is inside, as a creator sees it: before the numbers are there, with them,
 * when they can't be read, and when there is nobody.
 */
import type {
  OpenPortal,
  PortalDoc,
  PortalInside,
  PortalPeople,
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
import { freshStage } from '$lib/portal-maker/path';
import ThePeople from './ThePeople.svelte';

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

const stage = (id: string, name: string, ...pieces: string[]) => ({
  ...freshStage(name),
  id,
  practices: pieces.map((content) => ({ content, tryIt: false })),
});
const LIVE: PortalDoc = {
  ...blankPortal('Ash'),
  stages: [
    stage('s1', 'The threshold'),
    stage('s2', '', 'a'),
    stage('s3', 'The dark'),
  ],
};
const INSIDE: PortalInside = { bought: 14, given: 0, monthly: 0, members: 23 };
const NONE: PortalInside = { bought: 0, given: 0, monthly: 0, members: 0 };
const COME: PortalPeople = {
  ...INSIDE,
  inside: 37,
  active: 12,
  finished: 7,
  earned: 269_400,
  reached: [
    { stageId: 's1', people: 37 },
    { stageId: 's2', people: 29 },
    { stageId: 's3', people: 10 },
  ],
};

function show(over: Partial<OpenPortal> = {}) {
  portal += 1;
  const answers: ((answer: unknown) => void)[] = [];
  const readPeople = vi.fn(
    (_: string) => new Promise<never>((yes) => answers.push(yes as never))
  );
  maker = createMaker(
    {
      id: `p${portal}`,
      state: 'live',
      pageUp: true,
      slug: 'ash',
      onFront: false,
      rev: 1,
      draft: null,
      live: LIVE,
      pictures: {},
      pieces: {
        a: {
          title: 'Salt',
          kind: 'video',
          minutes: 52,
          picture: null,
          published: true,
          leavesLibrary: false,
          portalsOnly: false,
          gone: false,
          left: false,
        },
      },
      inside: INSIDE,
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
    { id: 'o1', name: 'MARROW', slug: 'marrow' } as never,
    { readPeople } as never
  );
  const [onsee, oncopy] = [vi.fn(), vi.fn()];
  component = mount(ThePeople, {
    target: document.body,
    props: { maker, onsee, oncopy },
  });
  flushSync();
  const answer = async (what: unknown) => {
    answers.at(-1)?.(what);
    await new Promise((r) => setTimeout(r));
    flushSync();
  };
  const come = (more: Partial<PortalPeople> = {}) =>
    answer({ ok: true, people: { ...COME, ...more } });
  return { readPeople, answer, come, onsee, oncopy };
}
const words = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const rows = () =>
  [...document.querySelectorAll('ol li')].map((li) =>
    [...li.children]
      .map((c) => c.textContent?.trim())
      .filter(Boolean)
      .join(' ')
  );
const bars = () =>
  [...document.querySelectorAll<HTMLElement>('.people__bar i')].map((i) =>
    Number(i.style.getPropertyValue('--of')).toFixed(2)
  );
const press = (label: string) => {
  const found = [...document.querySelectorAll('button')].find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === label
  );
  found?.click();
  flushSync();
  return !!found;
};

describe('who is inside', () => {
  it('is said at once, with every stage by its name, before anything is read', () => {
    const { readPeople } = show();
    expect(readPeople.mock.calls).toEqual([['30d']]);
    expect(words()).toContain('37 people inside.');
    expect(words()).toContain('14 bought it and 23 came with a membership.');
    expect(words()).not.toContain('finished');
    expect(rows()).toEqual(['I The threshold', 'II Stage II', 'III The dark']);
    expect(document.querySelector('ol')?.getAttribute('aria-busy')).toBe(
      'true'
    );
    expect(words()).not.toMatch(/Nobody|Nothing/);
  });

  it('is how far they have come, and where most of them stayed', async () => {
    const { come } = show();
    await come();
    expect(words()).toContain('7 have finished.');
    expect(rows()).toEqual([
      'I The threshold 37 began',
      'II Stage II 29 reached it',
      'III The dark 10 reached it',
    ]);
    expect(bars()).toEqual(['1.00', '0.78', '0.27']);
    expect(words()).toContain('19 people haven’t gone on to The dark yet.');
    expect(words()).toContain('The stage before it is 52 min long.');
    expect(words()).toContain('People paid £2,694. 12 people were here.');
  });

  it('is drawn against all of them, those who have not begun too', async () => {
    const { come } = show();
    await come({
      bought: 77,
      inside: 100,
      reached: [{ stageId: 's1', people: 50 }],
    });
    // Where nobody is yet there is no bar, not even its first hair.
    expect(bars()).toEqual(['0.50']);
    expect(rows()[2]).toBe('III The dark Nobody yet');
  });

  it('is as it is now: somebody who joined since is counted', async () => {
    const { come } = show({ inside: NONE });
    expect(words()).toContain('Nobody is inside yet.');
    await come({ bought: 1, members: 0, inside: 1 });
    expect(words()).toContain('One person inside.');
    expect(rows()).toHaveLength(3);
  });

  it('leads from a stage, and from the gap, to that stage on the path', async () => {
    const { come, onsee } = show();
    await come();
    press('The dark: open it on the path');
    press('Look at that stage');
    expect(onsee.mock.calls).toEqual([['s3'], ['s2']]);
  });

  it('leads nowhere from a stage that is out of the draft', async () => {
    const { come } = show({
      draft: { ...LIVE, stages: LIVE.stages.filter(({ id }) => id !== 's2') },
    });
    await come();
    expect(rows()[1]).toContain('Stage II');
    expect(press('Stage II: open it on the path')).toBe(false);
    expect(press('Look at that stage')).toBe(false);
    expect(press('The dark: open it on the path')).toBe(true);
  });
});

describe('another time', () => {
  it('changes what was paid and who was here, and nothing else waits', async () => {
    const { come, readPeople } = show();
    await come();
    press('7 days');
    expect(readPeople).toHaveBeenLastCalledWith('7d');
    expect(words()).not.toContain('£2,694');
    expect(rows()[0]).toBe('I The threshold 37 began');
    await come({ earned: 0, active: 1 });
    expect(words()).toContain('Nothing was paid. One person was here.');
    const on = document.querySelector('[aria-pressed=true]');
    expect(on?.textContent).toBe('7 days');
  });
});

describe('when they can’t be read', () => {
  it('it says so, still knows how many there are, and tries again', async () => {
    const { answer, come, readPeople } = show();
    await answer({ ok: false });
    const said = document.querySelector('[role=alert]')?.textContent;
    expect(said).toContain('The numbers could not be read just now.');
    expect(words()).toContain('37 people inside.');
    expect(rows()).toEqual([]);
    expect(words()).not.toMatch(/Nobody|Nothing was/);
    press('Try again');
    expect(readPeople).toHaveBeenCalledTimes(2);
    expect(document.querySelector('[role=alert]')).toBeNull();
    await come();
    expect(rows()).toHaveLength(3);
  });

  it('for one time only, the stages stay as they were', async () => {
    const { answer, come } = show();
    await come();
    press('90 days');
    await answer({ ok: false, message: 'Not just now.' });
    expect(document.querySelector('[role=alert]')?.textContent).toContain(
      'Not just now.'
    );
    expect(rows()).toHaveLength(3);
  });
});

describe('when there is nobody', () => {
  it('on sale: there is a link to share', async () => {
    const { come, oncopy } = show({ inside: NONE });
    await come({
      ...NONE,
      inside: 0,
      reached: [],
      earned: 0,
      active: 0,
      finished: 0,
    });
    expect(words()).toContain('Share its link');
    expect(document.querySelector('ol')).toBeNull();
    press('Copy its link');
    expect(oncopy).toHaveBeenCalledTimes(1);
  });

  it('off sale: there is none', () => {
    show({ inside: NONE, state: 'off' });
    expect(words()).toContain('nobody new can join');
    expect(press('Copy its link')).toBe(false);
  });
});

it('never leaves a period blank: it is being read, or could not be', async () => {
  const { answer, come } = show();
  const time = () =>
    document.querySelector('section [role=status]')?.textContent?.trim();
  expect(time()).toBe('Reading…');
  await answer({ ok: false });
  expect(time()).toBe('This could not be read either.');
  [...document.querySelectorAll('button')]
    .find((b) => b.textContent?.includes('Try again'))
    ?.click();
  flushSync();
  expect(time()).toBe('Reading…');
  await come();
  expect(time()).toContain('People paid');
});
