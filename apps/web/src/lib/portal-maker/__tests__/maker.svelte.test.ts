/** One portal being worked on: what it starts from, what it sends, and what it says it still wants. */

import type { OpenPortal, PortalDoc } from '@codex/shared-types';
import { DEFAULT_PORTAL_PAGE, LOOK_KEY } from '@codex/validation/pure';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blankPortal } from '../blank';
import {
  createMaker,
  type Maker,
  type MakerServer,
  stepOfPart,
} from '../maker.svelte';

vi.mock('$lib/portals/engraving/draw-cover', () => ({ drawCover: vi.fn() }));

const COVER = 'http://cdn/courses/c1/cover/1600x1000-547c8414/md.webp';
const LIVE: PortalDoc = {
  ...blankPortal('Quiet water'),
  cover: { key: 'k', w: 1600, h: 1000, drawn: 'ink1-547c8414' },
  stages: [
    {
      id: 's1',
      name: 'Arrive',
      gloss: '',
      about: '',
      picture: null,
      practices: [{ content: 'a', tryIt: false }],
    },
  ],
  price: { once: 4900, monthly: null, yearly: null, memberships: [] },
};
const piece = {
  title: 'The long exhale',
  kind: 'audio' as const,
  minutes: 12,
  picture: null,
  published: true,
  leavesLibrary: false,
  portalsOnly: false,
  gone: false,
  left: false,
};
const opened = (over: Partial<OpenPortal> = {}): OpenPortal => ({
  id: 'p1',
  state: 'live',
  pageUp: true,
  slug: 'quiet-water',
  onFront: true,
  rev: 3,
  draft: null,
  live: LIVE,
  pictures: { k: COVER },
  pieces: { a: piece },
  inside: { bought: 3, given: 1, monthly: 2, members: 4 },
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
});
const ORG = {
  id: 'o1',
  name: 'MARROW',
  slug: 'of-blood-and-bones',
  brandFineTune: { tokenOverrides: JSON.stringify({ [LOOK_KEY]: 'drawn' }) },
};

let maker: Maker | null = null;
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => {
  maker?.dispose();
  maker = null;
  vi.useRealTimers();
});
function start(
  over: Partial<OpenPortal> = {},
  org: object = ORG,
  whole: object = {}
) {
  const server = {
    save: vi.fn(async ({ rev }: { rev: number }) => ({
      ok: true as const,
      rev: rev + 1,
      savedAt: '',
    })),
    read: vi.fn(async (): Promise<OpenPortal | null> => null),
    changeAddress: vi.fn(async (slug: string) => ({ ok: true as const, slug })),
    keepPicture: vi.fn(),
    keepDrawings: vi.fn(),
    whole,
  };
  const portal = createMaker(
    opened(over),
    org as never,
    server as unknown as MakerServer
  );
  maker = portal;
  return { portal, server };
}

describe('what it starts from', () => {
  it('is the draft, else what is live, else nothing but room', () => {
    const draft = { ...LIVE, title: 'Still water' };
    expect(start({ draft }).portal.desk.doc.title).toBe('Still water');
    expect(start().portal.desk.doc.title).toBe('Quiet water');
    expect(start({ live: null }).portal.desk.doc).toEqual(blankPortal());
  });
});

describe('the first time it is published from here', () => {
  const old = {
    from: 'oldPage' as const,
    live: {
      ...LIVE,
      line: 'Ten nights',
      oldWords: [{ part: 'faq', text: 'Ask me', title: true }],
    },
    oldParts: ['faq', 'hero'],
    oldLine: 'Grief moves.',
  };
  const TODAYS = { ...ORG, brandFineTune: { tokenOverrides: null } };

  it('says what goes from today’s page, and nothing of the kind of a drawn one', () => {
    expect(start(old, TODAYS).portal.firstTime).toEqual({
      titles: [{ title: 'Ask me', part: 'Questions' }],
      order: ['The opening', 'Questions'],
      line: { was: 'Grief moves.', now: 'Ten nights' },
    });
    maker?.dispose();
    expect(start(old).portal.firstTime).toEqual({
      titles: [],
      order: null,
      line: { was: 'Grief moves.', now: 'Ten nights' },
    });
  });

  it('says the line as it is written by now', () => {
    const { portal } = start(old);
    portal.desk.edit((doc) => {
      doc.line = 'Eleven nights';
    });
    expect(portal.firstTime?.line?.now).toBe('Eleven nights');
  });

  it('is over once it was, and never for one that nobody has yet', () => {
    expect(start({ ...old, from: 'maker' }).portal.firstTime).toBeNull();
    maker?.dispose();
    expect(start({ ...old, live: null }).portal.firstTime).toBeNull();
  });
});

describe('a change', () => {
  it('is counted at once, sent whole with the count, and shown to the page as plain data', async () => {
    const { portal, server } = start();
    expect(portal.changes).toBe(0);
    portal.desk.edit((doc) => {
      doc.title = 'Still water';
      doc.film = 'f';
    });
    flushSync();
    expect(portal.changes).toBe(2);
    expect(portal.shown.input.course.title).toBe('Still water');
    // It goes to another window: nothing in it may be a live object of ours.
    expect(() => structuredClone(portal.shown)).not.toThrow();
    await vi.advanceTimersByTimeAsync(1100);
    expect(server.save).toHaveBeenCalledWith(
      expect.objectContaining({ rev: 3, changes: 2 })
    );
    expect(portal.desk.rev).toBe(4);
  });
});

describe('what it still wants', () => {
  it('is on the step where it is put right', () => {
    const { portal } = start();
    expect(portal.wants).toEqual([]);
    portal.desk.edit((doc) => {
      doc.title = '';
      doc.stages = [];
      doc.price.once = null;
    });
    expect(portal.needs).toEqual(['name', 'practice', 'way_in']);
    expect(portal.wants).toEqual(['about', 'path', 'price']);
  });

  it('is a way in when the only one was a membership nobody new can take', () => {
    const inner = { name: 'Inner', monthly: 2500, yearly: 25000 };
    const memberships = [
      { ...inner, id: 't1', hidden: false },
      { ...inner, id: 't2', hidden: true },
    ];
    const { portal } = start({ memberships });
    const only = (id: string) =>
      portal.desk.edit((doc) => {
        doc.price = {
          once: null,
          monthly: null,
          yearly: null,
          memberships: [id],
        };
      });
    only('t1');
    expect(portal.wants).toEqual([]);
    only('gone');
    expect(portal.wants).toEqual(['price']);
    only('t2');
    expect(portal.wants).toEqual(['price']);
  });

  it('is a piece that was deleted, and never a film it hasn’t looked for', () => {
    const { portal } = start({ pieces: { a: { ...piece, gone: true } } });
    expect(portal.wants).toEqual(['path']);
    const other = start().portal;
    other.desk.edit((doc) => {
      doc.film = 'f1';
    });
    expect(other.wants).toEqual([]);
  });

  it('is the film it opens with, when that was deleted', () => {
    const film = (gone: boolean) => ({
      films: { f1: { title: 'Sea', minutes: 2, gone } },
      draft: { ...start().portal.desk.doc, film: 'f1' },
    });
    expect(start(film(false)).portal.wants).toEqual([]);
    expect(start(film(true)).portal.wants).toEqual(['about']);
  });
});

it('says that its page is down when it is, off sale or not', () => {
  const up = (over: Partial<OpenPortal>) => start(over).portal.pageUp;
  expect(up({ state: 'off', pageUp: false })).toBe(false);
  expect(up({ state: 'off', pageUp: true })).toBe(true);
});

describe('its pieces', () => {
  const found = {
    id: 'n',
    title: 'Salt',
    kind: 'video' as const,
    minutes: 9,
    picture: null,
    published: true,
    free: false,
    portalsOnly: false,
    inPortals: [],
  };
  const titles = ({ shown }: Maker) =>
    shown.input.stages.flatMap((s) => s.practices.map((p) => p.title));

  it('chosen since it was opened are on the page beside it, and are not missing', () => {
    const { portal } = start();
    portal.pieces.meet(found);
    portal.desk.edit((doc) => {
      doc.stages[0]?.practices.push({ content: 'n', tryIt: false });
    });
    expect(titles(portal)).toEqual(['The long exhale', 'Salt']);
    expect(portal.wants).toEqual([]);
  });

  it('come with a version that is taken from somewhere else', async () => {
    const { portal, server } = start();
    const theirs = structuredClone(LIVE);
    theirs.stages[0]?.practices.push({ content: 'n', tryIt: false });
    server.read.mockResolvedValueOnce(
      opened({
        draft: theirs,
        pieces: { a: piece, n: { ...piece, title: 'Salt' } },
      })
    );
    await portal.takeTheirs();
    expect(titles(portal)).toEqual(['The long exhale', 'Salt']);
  });
});

describe('beside the draft', () => {
  it('its cover’s address and drawings, everybody inside, and which page draws it', () => {
    const { portal } = start();
    expect(portal.coverAddress).toBe(COVER);
    expect(portal.drawn?.paper).toContain('ink1-547c8414');
    expect(portal.inside).toBe(10);
    expect(portal.onFront).toBe(true);
    expect([portal.draws, portal.shown.page]).toEqual([
      true,
      DEFAULT_PORTAL_PAGE,
    ]);
    const plain = start({}, { ...ORG, slug: 'studio-alpha' }).portal;
    expect([plain.draws, plain.shown.page]).toEqual([false, 'today']);
  });

  it('its address changes only when the server says so', async () => {
    const { portal, server } = start();
    await portal.changeAddress('still-water');
    expect(portal.slug).toBe('still-water');
    server.changeAddress.mockResolvedValueOnce({ ok: false } as never);
    await portal.changeAddress('taken');
    expect(portal.slug).toBe('still-water');
    expect(portal.changes).toBe(0);
  });
});

describe('publishing', () => {
  const begin = (over: Partial<OpenPortal> = {}, org = ORG) => {
    const publish = vi.fn(async (rev: number, liveRev: string) => ({
      ok: true as const,
      portal: {
        ...opened(over),
        rev: rev + 1,
        liveRev: `${liveRev}+`,
        notice: null,
      },
    }));
    const { portal, server } = start(over, org, { publish });
    return { portal, server, publish };
  };

  it('writes down the page it was shown on, which is no change and no step', async () => {
    const { portal, server, publish } = begin();
    await portal.whole.publish();
    expect(server.save.mock.lastCall?.[0]).toMatchObject({
      changes: 0,
      doc: { page: DEFAULT_PORTAL_PAGE },
    });
    expect(publish).toHaveBeenCalledWith(4, 'l1');
    expect(portal.changes).toBe(0);
    expect(portal.desk.canUndo).toBe(false);
  });

  it('writes it over no other that a step back or forward still has', async () => {
    const { portal } = begin();
    portal.desk.edit((doc) => {
      doc.page = 'touch';
    });
    portal.desk.undo();
    await portal.whole.publish();
    expect(portal.desk.doc.page).toBe(DEFAULT_PORTAL_PAGE);
    portal.desk.redo();
    expect(portal.desk.doc.page).toBe('touch');
  });

  it('writes no page down on today’s page, or over one that was chosen', async () => {
    const today = begin({}, { ...ORG, slug: 'studio-alpha' });
    await today.portal.whole.publish();
    expect(today.server.save).not.toHaveBeenCalled();
    expect(today.portal.desk.doc.page).toBeNull();
    const chosen = begin({ live: { ...LIVE, page: 'touch' } });
    await chosen.portal.whole.publish();
    expect(chosen.server.save).not.toHaveBeenCalled();
    expect(chosen.portal.desk.doc.page).toBe('touch');
  });

  it('is over what visitors have as it was last told: by a save, and by a publish', async () => {
    const { portal, server, publish } = begin({
      live: { ...LIVE, page: 'touch' },
    });
    server.save.mockResolvedValueOnce({
      ok: true,
      rev: 4,
      savedAt: '',
      liveRev: 'l2',
    } as never);
    portal.desk.edit((doc) => {
      doc.line = 'Ten nights';
    });
    await portal.whole.publish();
    expect(publish).toHaveBeenLastCalledWith(4, 'l2');
    await portal.whole.publish();
    expect(publish).toHaveBeenLastCalledWith(5, 'l2+');
  });

  it('sends an empty mark back as it came: a portal nobody ever filled has one', async () => {
    const { portal, server, publish } = begin({
      live: { ...LIVE, page: 'touch' },
    });
    server.save.mockResolvedValueOnce({
      ok: true,
      rev: 4,
      savedAt: '',
      liveRev: '',
    } as never);
    portal.desk.edit((doc) => {
      doc.line = 'Ten nights';
    });
    await portal.whole.publish();
    expect(publish).toHaveBeenLastCalledWith(4, '');
  });

  it('knows before the press that a monthly price can’t be changed yet', () => {
    const price = { ...LIVE.price, monthly: 1200, yearly: 12000 };
    const { portal } = begin({
      live: { ...LIVE, price },
      payers: { monthly: 2, yearly: 1 },
      plansReady: false,
    });
    expect(portal.needs).not.toContain('plan');
    expect(portal.paying).toBe(3);
    portal.desk.edit((doc) => {
      doc.price.monthly = 1500;
    });
    expect(portal.needs).toContain('plan');
    expect(portal.wants).toEqual(['price']);
    portal.desk.edit(portal.missing[0]?.mend as never);
    expect(portal.needs).not.toContain('plan');
    expect(portal.changes).toBe(0);
  });

  it('knows which price somebody pays, also one that was taken away', () => {
    const { portal } = begin({
      live: LIVE,
      lastPlan: { monthly: 1200, yearly: 12_000 },
      payers: { monthly: 2, yearly: 0 },
    });
    const sell = (monthly: number, yearly: number) => {
      portal.desk.edit((doc) => {
        doc.price.monthly = monthly;
        doc.price.yearly = yearly;
      });
      return portal.needs.includes('plan');
    };
    expect(sell(1500, 15_000)).toBe(true);
    // Nobody pays by the year.
    expect(sell(1200, 13_000)).toBe(false);
    expect(sell(1200, 12_000)).toBe(false);
  });

  it('knows a practice that can’t come in, on the step where it is', () => {
    const { portal } = begin({
      draft: LIVE,
      live: null,
      state: 'draft',
      pieces: { a: { ...piece, left: true } },
    });
    expect(portal.needs).toContain('left:a');
    expect(portal.wants).toContain('path');
    portal.desk.edit((doc) => {
      doc.stages = [];
    });
    expect(portal.needs).not.toContain('left:a');
  });

  it('knows whether its maker is here, and whether the space can be paid', () => {
    const { portal } = begin({
      live: LIVE,
      makerIsHere: false,
      payoutsReady: false,
      payoutsOf: { you: false, name: 'Ana' },
      spacePayoutsReady: false,
      spacePayoutsOf: { you: false, name: 'Bo' },
    });
    portal.desk.edit((doc) => {
      doc.price.monthly = 1200;
      doc.price.yearly = 12_000;
    });
    expect(portal.missing.map(({ key }) => key)).toEqual([
      'maker_left',
      'payouts_space',
    ]);
    expect(portal.missing[0]?.text).toContain('Ana made this portal');
    expect(portal.missing[1]?.text).toContain('Bo owns this space');
    portal.desk.edit(portal.missing[1]?.mend as never);
    expect(portal.needs).toEqual(['maker_left']);
  });
});

describe('changed somewhere else', () => {
  it('is not by ourselves: a save whose answer was lost is known again', async () => {
    const { portal, server } = start();
    server.save.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    portal.desk.edit((doc) => {
      doc.title = 'Mine';
    });
    await vi.advanceTimersByTimeAsync(1000);
    const [there] = server.save.mock.calls[0] as unknown as [
      { doc: OpenPortal['draft'] },
    ];
    server.read.mockResolvedValue(opened({ rev: 4, draft: there.doc }));
    server.save.mockResolvedValueOnce({
      ok: false,
      stale: { rev: 4, did: 'saved', by: 'Me', at: '' },
    } as never);
    portal.desk.edit((doc) => {
      doc.title = 'Mine still';
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(portal.desk.stale).toBeNull();
    expect(server.save.mock.calls.at(-1)?.[0]).toMatchObject({
      rev: 4,
      doc: { title: 'Mine still' },
    });
    expect(portal.desk.unsent).toBe(false);
  });

  const stale = { rev: 9, did: 'saved' as const, by: 'Ana', at: '' };
  async function clash() {
    const { portal, server } = start();
    server.save.mockResolvedValueOnce({ ok: false, stale } as never);
    portal.desk.edit((doc) => {
      doc.title = 'Mine';
    });
    await vi.advanceTimersByTimeAsync(1100);
    expect(portal.desk.stale).toEqual(stale);
    return { portal, server };
  }

  it('takes that version when asked, and mine can come back, with one undo to leave it', async () => {
    const { portal, server } = await clash();
    server.read.mockResolvedValueOnce(
      opened({ rev: 9, slug: 'theirs', draft: { ...LIVE, title: 'Theirs' } })
    );
    expect(await portal.takeTheirs()).toBe(true);
    expect([portal.desk.doc.title, portal.desk.rev, portal.slug]).toEqual([
      'Theirs',
      9,
      'theirs',
    ]);
    portal.bringBack();
    expect(portal.desk.doc.title).toBe('Mine');
    expect(portal.desk.leftBehind).toBeNull();
    portal.desk.undo();
    expect(portal.desk.doc.title).toBe('Theirs');
  });

  it('keeps this one, and tells its changes from what they published', async () => {
    const { portal, server } = await clash();
    server.read.mockResolvedValueOnce(
      opened({
        rev: 9,
        liveRev: 'l2',
        live: { ...LIVE, title: 'Theirs' },
        draft: null,
      })
    );
    await portal.keepMine();
    expect(portal.desk.doc.title).toBe('Mine');
    expect(portal.desk.stale).toBeNull();
    expect(portal.changeList).toMatchObject([
      { was: ['Theirs'], now: ['Mine'] },
    ]);
    await vi.advanceTimersByTimeAsync(1100);
    expect(server.save).toHaveBeenLastCalledWith(
      expect.objectContaining({ rev: stale.rev, changes: 1 })
    );
  });

  it('keeps this one as well when nothing can be read', async () => {
    const { portal, server } = await clash();
    server.read.mockRejectedValueOnce(new Error('offline'));
    await portal.keepMine();
    expect(portal.desk.doc.title).toBe('Mine');
    expect(portal.desk.stale).toBeNull();
  });

  it('changes nothing when that version can’t be read', async () => {
    const { portal, server } = await clash();
    server.read.mockRejectedValueOnce(new Error('offline'));
    expect(await portal.takeTheirs()).toBe(false);
    expect(portal.desk.doc.title).toBe('Mine');
    expect(portal.desk.stale).toEqual(stale);
  });
});

it('knows where each part of the page is written', () => {
  expect(
    ['title', 'start', 'stage-3', 'price', 'guide', 'faq'].map(stepOfPart)
  ).toEqual(['about', 'about', 'path', 'price', 'page', 'page']);
});
