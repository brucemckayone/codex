/**
 * The last step, as somebody reads and presses it: what will change, what it
 * means for people inside, what stands in the way, and how each press ends. The
 * server is a stand-in; the maker is the real one.
 */
import type {
  OpenPortal,
  PortalDoc,
  PublishedPortal,
} from '@codex/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const toasts = vi.hoisted(() => ({
  add: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock('$lib/components/ui/Toast/toast-store', () => ({ toast: toasts }));

import { blankPortal } from '$lib/portal-maker/blank';
import {
  createMaker,
  type Maker,
  type MakerServer,
} from '$lib/portal-maker/maker.svelte';
import { freshStage } from '$lib/portal-maker/path';
import type { PublishServer } from '$lib/portal-maker/publish-work.svelte';
import ThePublish from './ThePublish.svelte';

const piece = (title: string, published = true) => ({
  title,
  kind: 'audio' as const,
  minutes: 4,
  picture: null,
  published,
  leavesLibrary: false,
  portalsOnly: false,
  gone: false,
  left: false,
});
const LIVE: PortalDoc = {
  ...blankPortal('Quiet water'),
  line: 'Ten nights',
  stages: [
    {
      ...freshStage('Arrive'),
      id: 's1',
      practices: [{ content: 'a', tryIt: false }],
    },
  ],
  price: { once: 4900, monthly: null, yearly: null, memberships: ['t1'] },
};
const NOBODY = { bought: 0, given: 0, monthly: 0, members: 0 };
const MARROW = { id: 'o', name: 'MARROW', slug: 'of-blood-and-bones' };

let component: ReturnType<typeof mount> | null = null;
let maker: Maker;
let portals = 0;
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  maker.dispose();
  document.body.innerHTML = '';
});

function show(
  over: Partial<OpenPortal> = {},
  whole: Partial<PublishServer> = {},
  org: object = MARROW
) {
  portals += 1;
  const open: OpenPortal = {
    id: `p${portals}`,
    state: 'live',
    pageUp: true,
    slug: 'quiet-water',
    onFront: false,
    rev: 4,
    draft: null,
    live: LIVE,
    pictures: {},
    pieces: { a: piece('Breath'), b: piece('Bone', false) },
    films: {},
    inside: { ...NOBODY, bought: 2 },
    memberships: [
      { id: 't1', name: 'Circle', monthly: 1500, yearly: 15000, hidden: false },
    ],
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
    oldParts: null,
    oldLine: null,
    ...over,
  };
  const publish = vi.fn(async (rev: number) => ({
    ok: true as const,
    portal: {
      ...open,
      state: 'live',
      rev: rev + 1,
      draft: null,
      live: $state.snapshot(maker.desk.doc),
      from: 'maker',
      oldParts: null,
      oldLine: null,
      notice: null,
    } as PublishedPortal,
  }));
  const server = {
    save: vi.fn(async ({ rev }: { rev: number }) => ({
      ok: true,
      rev: rev + 1,
      savedAt: '',
    })),
    publishPiece: vi.fn(async () => ({ ok: true })),
    whole: { publish, ...whole },
  };
  maker = createMaker(open, org as never, server as unknown as MakerServer);
  const on = {
    onfix: vi.fn(),
    onwords: vi.fn(),
    oncopy: vi.fn(),
    ongone: vi.fn(),
  };
  component = mount(ThePublish, {
    target: document.body,
    props: {
      maker,
      whole: maker.whole,
      link: 'https://marrow.example/journeys/quiet-water',
      ...on,
    } as never,
  });
  flushSync();
  return { ...on, server, publish };
}
const edit = (change: (doc: PortalDoc) => void) => {
  maker.desk.edit(change);
  flushSync();
};
const settle = async () => {
  for (let i = 0; i < 12; i += 1) await Promise.resolve();
  await new Promise((r) => setTimeout(r));
  flushSync();
};
const text = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const said = () => text(document.body);
const head = () => document.querySelector('h2') as HTMLElement;
const button = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (b) => text(b) === label || b.getAttribute('aria-label') === label
  );
const press = async (label: string) => {
  const it = button(label);
  if (!it) throw new Error(`There is no "${label}" in: ${said()}`);
  it.click();
  await settle();
};

describe('changes that wait', () => {
  it('are each said, and each put back by itself', async () => {
    show();
    expect(text(head())).toBe('Everything you’ve written is live.');
    expect(button('Publish it')).toBeUndefined();
    edit((d) => {
      d.title = 'Still water';
      d.line = 'Eleven nights';
    });
    expect(text(head())).toBe('2 changes are waiting.');
    expect(said()).toContain('Was: Quiet water');
    await press('Put it back: Its name');
    expect(maker.desk.doc.title).toBe('Quiet water');
    expect(text(head())).toBe('One change is waiting.');
    expect(document.querySelector('[role=status]')?.textContent).toBe(
      'Its name is as visitors have it.'
    );
    // The row went with its button: the next one has the cursor.
    expect(document.activeElement).toBe(
      button('Put it back: What it is, in a line')
    );
  });

  it('are published, and the news is read out where they were', async () => {
    const { publish } = show();
    edit((d) => {
      d.line = 'Eleven nights';
    });
    await press('Publish it');
    expect(publish).toHaveBeenCalledWith(5, 'l1');
    expect(text(head())).toBe('It’s live.');
    expect(document.activeElement).toBe(head());
    expect(maker.changes).toBe(0);
    edit((d) => {
      d.line = 'Twelve';
    });
    expect(text(head())).toBe('One change is waiting.');
  });

  it('say that nobody inside loses anything, but not when a membership goes', () => {
    show();
    edit((d) => {
      d.line = 'Eleven nights';
    });
    const safe =
      '2 people are inside. Nothing they have or have finished is lost when you publish.';
    expect(said()).toContain(safe);
    edit((d) => {
      d.price.memberships = [];
    });
    expect(said()).not.toContain(safe);
    expect(said()).toContain(
      'Then they lose it, unless they have it another way.'
    );
  });

  it('are thrown away, and brought back with one press', async () => {
    const discard = vi.fn(async (rev: number) => ({
      ok: true as const,
      portal: { live: LIVE, rev: rev + 1, draft: null } as never,
    }));
    show({}, { discard });
    edit((d) => {
      d.line = 'Eleven nights';
    });
    await press('Throw these changes away');
    expect(maker.desk.doc.line).toBe('Ten nights');
    expect(text(head())).toBe('Everything you’ve written is live.');
    toasts.add.mock.lastCall?.[0].action.onPress();
    flushSync();
    expect(maker.desk.doc.line).toBe('Eleven nights');
  });
});

describe('a portal nobody has seen', () => {
  it('says what a buyer needs, with what is there ticked, and can’t be published before', async () => {
    const { onfix } = show({
      state: 'draft',
      pageUp: false,
      live: null,
      inside: NOBODY,
      draft: { ...blankPortal('Ash'), stages: [freshStage('')] },
    });
    expect(text(head())).toBe('2 things first.');
    expect(said()).toContain('It has a name');
    expect(button('Publish')?.disabled).toBe(true);
    await press('Set the price');
    expect(onfix).toHaveBeenCalledWith(
      expect.objectContaining({ step: 'price' })
    );
    // An empty stage can wait: it stops nobody.
    expect(said()).toContain('These can wait');
  });

  it('is open after the first time', async () => {
    show({ state: 'draft', live: null, inside: NOBODY, draft: LIVE });
    expect(text(head())).toBe('It’s ready.');
    await press('Publish');
    expect(text(head())).toBe('It’s open.');
    expect(maker.state).toBe('live');
  });

  it('has a practice published from here', async () => {
    const { server } = show({
      state: 'draft',
      live: null,
      inside: NOBODY,
      draft: {
        ...LIVE,
        stages: [
          {
            ...freshStage('I'),
            practices: ['a', 'b'].map((content) => ({ content, tryIt: false })),
          },
        ],
      },
    });
    expect(said()).toContain('“Bone” in I isn’t published');
    // Its press says which it is of: the portal's own says nearly the same.
    const of = button('Publish it')?.getAttribute('aria-describedby') ?? '';
    expect(text(document.getElementById(of))).toContain('“Bone”');
    await press('Publish it');
    expect(server.publishPiece).toHaveBeenCalledWith('b');
    expect(said()).not.toContain('isn’t published');
  });
});

describe('a publish that doesn’t end well', () => {
  const change = () =>
    edit((d) => {
      d.line = 'Eleven nights';
    });

  it('without an answer says that nobody knows, and is tried again', async () => {
    const publish = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    show({}, { publish });
    change();
    await press('Publish it');
    expect(text(document.querySelector('[role=alert]'))).toContain(
      'We couldn’t tell whether it was published. Trying again is safe.'
    );
    expect(said()).not.toContain('Failed to fetch');
    expect(said()).not.toContain('Nothing was published');
    await press('Try again');
    expect(publish).toHaveBeenCalledTimes(2);
  });

  it('that is refused says why, and offers no press that would be refused again', async () => {
    const message =
      'The monthly price can’t be changed from here yet. Nothing was published.';
    show({}, { publish: async () => ({ ok: false, message }) });
    change();
    await press('Publish it');
    expect(text(document.querySelector('[role=alert]'))).toBe(message);
    expect(text(head())).toBe('One change is waiting.');
  });

  it('that is refused without a word says that visitors see what they did', async () => {
    show({}, { publish: async () => ({ ok: false }) });
    change();
    await press('Publish it');
    expect(said()).toContain('Nothing was published. Visitors still see');
    expect(button('Try again')).toBeTruthy();
  });

  it('of a portal nobody has seen speaks of no version from before', async () => {
    show(
      { state: 'draft', live: null, inside: NOBODY, draft: LIVE },
      { publish: async () => ({ ok: false }) }
    );
    await press('Publish');
    expect(text(document.querySelector('[role=alert]'))).toBe(
      'Nothing was published. Everything you wrote is kept. Try again'
    );
  });

  it('for a practice that can’t be opened says why, there', async () => {
    const { server } = show({
      draft: {
        ...LIVE,
        stages: [
          {
            ...freshStage('I'),
            practices: [{ content: 'b', tryIt: false }],
          },
        ],
      },
    });
    server.publishPiece.mockResolvedValueOnce({
      ok: false,
      message: 'It is still being made to play.',
    } as never);
    await press('Publish it');
    expect(toasts.error).toHaveBeenCalledWith(
      'It is still being made to play.'
    );
  });

  it('over a page that was changed meanwhile tells anew what will change', async () => {
    const now = { ...LIVE, forYou: 'You are tired.' };
    const { publish } = show(
      {},
      {
        publish: vi.fn(async (rev: number) => ({
          ok: false as const,
          reopened: {
            state: 'live',
            live: now,
            liveRev: 'l2',
            rev,
          } as OpenPortal,
        })),
      }
    );
    expect(publish).not.toHaveBeenCalled();
    change();
    expect(text(head())).toBe('One change is waiting.');
    await press('Publish it');
    expect(text(document.querySelector('[role=alert]'))).toBe(
      'What visitors have was changed somewhere else, so nothing was published. The changes above are from how it is now.'
    );
    // What was written over there would go with this publish: it is said.
    expect(text(head())).toBe('2 changes are waiting.');
    expect(said()).toContain('Was: You are tired.');
  });

  it('of one that a colleague took off sale says what the press would do now', async () => {
    show(
      {},
      {
        publish: async (rev) => ({
          ok: false,
          reopened: { state: 'off', live: LIVE, liveRev: 'l2', rev } as never,
        }),
      }
    );
    change();
    await press('Publish it');
    expect(text(document.querySelector('[role=alert]'))).toBe(
      'It was taken off sale somewhere else since you opened it, so nothing was published. If you publish now, it is on sale again.'
    );
    expect(text(head())).toBe('It’s off sale.');
    expect(button('Publish, and put it back on sale')).toBeTruthy();
  });

  it('that the server finds something missing in leads to it', async () => {
    const { onfix } = show(
      {},
      { publish: async () => ({ ok: false, needs: ['payouts'] }) }
    );
    change();
    await press('Publish it');
    expect(said()).toContain('Nothing was done. It needs this first:');
    await press('Set them up');
    expect(onfix).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'payouts', step: 'price' })
    );
  });

  it('for somebody at the checkout says when to try again, and can be tried again', async () => {
    show(
      {},
      { publish: async () => ({ ok: false, needs: ['plan_checkout'] }) }
    );
    change();
    await press('Publish it');
    const alert = document.querySelector('[role=alert]');
    // Nothing is missing, so nothing is said to be needed first.
    expect(text(alert)).toMatch(
      /^Nothing was published\. Somebody is at the checkout/
    );
    expect(text(alert)).toContain('Try again in an hour.');
    expect(alert?.querySelector('button')).toBeNull();
    expect(button('Publish it')?.disabled).toBe(false);
  });

  it('for somebody else’s payouts says whose, with nothing to press', () => {
    show({
      draft: { ...LIVE, price: { ...LIVE.price, once: 4900 } },
      payoutsReady: false,
      payoutsOf: { you: false, name: 'Ana' },
    });
    const said = [...document.querySelectorAll('li')].find((li) =>
      text(li).includes('Ana’s payouts aren’t set up')
    );
    expect(said).toBeTruthy();
    expect(said?.querySelector('button, a')).toBeNull();
    expect(button('Set them up')).toBeFalsy();
  });
});

describe('somebody without a mouse', () => {
  const change = () =>
    edit((d) => {
      d.line = 'Two practices, for ten nights';
    });
  const hold = (what: string) => {
    button(what)?.focus();
    expect(document.activeElement).toBe(button(what));
  };

  it('keeps their place when a press is refused, and sees the reason', async () => {
    let refuse: (answer: object) => void = () => {};
    const publish = vi.fn(
      () =>
        new Promise<never>((resolve) => {
          refuse = resolve as never;
        })
    );
    show({}, { publish });
    change();
    hold('Publish it');
    await press('Publish it');
    // It says that it is at work, and takes no second press.
    const at = button('Publishing');
    expect(at?.getAttribute('aria-disabled')).toBe('true');
    expect(at?.disabled).toBe(false);
    at?.click();
    refuse({ ok: false, message: 'No' });
    await settle();
    expect(publish).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(button('Publish it'));
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.instances[0]).toBe(
      document.querySelector('[role=alert]')
    );
  });

  it('is at the top when what they pressed is gone', async () => {
    show({}, { publish: async () => ({ ok: false }) });
    change();
    await press('Publish it');
    hold('Try again');
    await press('Try again');
    expect(document.activeElement).toBe(head());
    // "Two practices", where there is one… and then five.
    edit((d) => {
      d.stages.push({
        ...freshStage('Stay'),
        practices: ['c', 'd', 'e', 'f'].map((content) => ({
          content,
          tryIt: false,
        })),
      });
    });
    hold('Change it to five');
    await press('Change it to five');
    expect(maker.desk.doc.line).toBe('Five practices, for ten nights');
    expect(document.activeElement).toBe(head());
  });
});

describe('a portal with nothing to publish', () => {
  it('says its address, to copy, and what is worth a look without a “first”', async () => {
    const { oncopy } = show({
      live: { ...LIVE, stages: [...LIVE.stages, freshStage('Empty')] },
    });
    expect(text(document.querySelector('.out__address'))).toBe(
      'marrow.example/journeys/quiet-water Copy'
    );
    await press('Copy its link');
    expect(oncopy).toHaveBeenCalledTimes(1);
    const over = () =>
      [...document.querySelectorAll('h3')]
        .map(text)
        .find((words) => words.startsWith('Worth a look'));
    expect(over()).toBe('Worth a look');
    edit((d) => {
      d.line = 'Eleven nights';
    });
    expect(over()).toBe('Worth a look first');
    // Its address is of what is live, and that isn't the news now.
    expect(document.querySelector('.out__address')).toBeNull();
  });
});

describe('off sale', () => {
  const sell = async (on: boolean) => ({
    ok: true as const,
    state: on ? ('live' as const) : ('off' as const),
    pageUp: true,
    liveRev: 'l2',
  });

  it('says who keeps it and who goes on being charged, before the press', async () => {
    show(
      {
        inside: { ...NOBODY, bought: 2, monthly: 3 },
        payers: { monthly: 2, yearly: 1 },
      },
      { sell }
    );
    const sale = () => text(document.querySelector('#sale'));
    expect(sale()).toContain('The 5 people inside keep it.');
    expect(sale()).toContain(
      '3 people pay for it by the month or the year. They keep it, and go on being charged until they stop it themselves. Once they have stopped, they can’t start again.'
    );
    await press('Take it off sale');
    expect(text(head())).toBe('It’s off sale.');
    expect(document.activeElement).toBe(head());
    // Said once.
    expect(toasts.success).not.toHaveBeenCalled();
    expect(document.querySelector('#sale')).toBeNull();
    await press('Put it back on sale');
    expect(text(head())).toBe('Everything you’ve written is live.');
  });

  it('with changes that wait is put back with them, or as it was', async () => {
    const sold = vi.fn(sell);
    const { publish } = show({ state: 'off' }, { sell: sold });
    edit((d) => {
      d.line = 'Eleven nights';
    });
    await press('Put it back on sale as it was');
    expect(sold).toHaveBeenCalledWith(true);
    expect(publish).not.toHaveBeenCalled();
    expect(text(head())).toBe('One change is waiting.');
    maker.dispose();
    if (component) unmount(component);
    document.body.innerHTML = '';
    show({ state: 'off' });
    edit((d) => {
      d.line = 'Eleven nights';
    });
    await press('Publish, and put it back on sale');
    expect(said()).toContain('It’s on sale again, as it is now.');
  });
});

describe('deleting', () => {
  it('takes a second press, which can be let go', async () => {
    const remove = vi.fn(async () => ({ ok: true as const }));
    const { ongone } = show({ inside: NOBODY }, { remove });
    await press('Delete it');
    expect(remove).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button('Delete Quiet water for good'));
    await press('Keep it');
    await press('Delete it');
    await press('Delete Quiet water for good');
    expect(remove).toHaveBeenCalledTimes(1);
    expect(ongone).toHaveBeenCalledTimes(1);
  });

  it('is not offered while somebody pays and can’t go in just now', () => {
    show({ inside: NOBODY, payers: { monthly: 1, yearly: 0 } });
    expect(document.querySelector('#delete button')).toBeNull();
    expect(text(document.querySelector('#delete'))).toContain('pays');
  });

  it('is refused while somebody is at the checkout, and when they have it it isn’t offered', async () => {
    const payers = { monthly: 0, yearly: 0 };
    const uses = [
      { inside: NOBODY, payers, checkout: true },
      { inside: { ...NOBODY, bought: 1 }, payers, checkout: false },
    ];
    show(
      { inside: NOBODY },
      {
        remove: async () => ({
          ok: false,
          message: 'Somebody has this portal, so it can’t be deleted',
          inUse: uses.shift(),
        }),
      }
    );
    await press('Delete it');
    await press('Delete Quiet water for good');
    expect(text(document.querySelector('[role=alert]'))).toBe(
      'Somebody is at the checkout with it, so it can’t be deleted now. Try again in an hour.'
    );
    await press('Delete Quiet water for good');
    expect(document.querySelector('#delete button')).toBeNull();
    expect(said()).toContain('One person is inside, so it can’t be deleted.');
  });

  it('is not offered while somebody is inside, and says so', () => {
    show();
    expect(text(document.querySelector('#delete'))).toBe(
      'Delete it 2 people are inside, so it can’t be deleted.'
    );
    expect(document.querySelector('#delete button')).toBeNull();
  });
});

describe('the first time from here', () => {
  const old: Partial<OpenPortal> = {
    from: 'oldPage',
    oldParts: ['hero', 'faq', 'problem'],
    oldLine: 'Grief is not a problem to be solved.',
    live: {
      ...LIVE,
      oldWords: [
        { part: 'faq', title: true, text: 'You may ask' },
        { part: 'button', title: false, text: 'Walk in' },
      ],
    },
  };
  const change = () =>
    edit((d) => {
      d.line = 'Eleven nights';
    });

  it('says where it is edited from then on, what visitors stop seeing, and where the rest is', async () => {
    const { onwords } = show(
      old,
      {},
      { id: 'b', name: 'Bakery', slug: 'bakery' }
    );
    // Nothing to publish yet, so nothing to say.
    expect(said()).not.toContain('The first time you publish it from here');
    change();
    expect(said()).toContain(
      'From then on you edit this portal here. The old page builder doesn’t open it any more. Your other portals are as they were.'
    );
    expect(said()).toContain('“You may ask”, over Questions');
    expect(said()).toContain(
      'read “Eleven nights” from now on. Until now they read: “Grief is not a problem to be solved.”'
    );
    expect(said()).toContain(
      'The parts come in this order: The opening, Why someone would come, Questions.'
    );
    edit((d) => {
      d.line = '';
    });
    expect(said()).toContain('read its line from now on, and it has none.');
    edit((d) => {
      d.line = 'Grief is not a problem to be solved.';
    });
    expect(said()).not.toContain('Until now they read');
    await press('See them');
    expect(onwords).toHaveBeenCalled();
    await press('Publish it');
    change();
    expect(said()).not.toContain('The first time you publish it from here');
  });
});
