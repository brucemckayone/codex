import { describe, expect, it, vi } from 'vitest';
import type { PlaceSets } from '../place-sets';
import type { OrgSets } from '../sets';
import { type ExploreShelves, exploreOf } from './explore';

type Sets = Partial<Pick<OrgSets, 'catalogue' | 'standing' | 'activity'>>;

const read = { ok: true as const, pieces: [], total: 0, capped: false };
const catalogue = {
  kinds: { video: read, audio: read, written: { ok: false as const } },
  topics: { ok: true as const, value: [] },
  portals: { ok: true as const, value: [] },
} as unknown as OrgSets['catalogue'];
const standing = {
  ok: true,
  value: { team: false, tierId: null, following: false, bought: [] },
} as unknown as OrgSets['standing'];
const activity = {
  underWay: { ok: true, value: { items: [{ id: 'a' }], total: 1 } },
  yours: { ok: true, value: [] },
} as unknown as OrgSets['activity'];

const later = vi.fn();
/** Sets that are held, and what lands of the rest. */
const place = (held: Sets, rest: Sets = {}): PlaceSets => {
  later.mockImplementation((name: keyof Sets) =>
    Promise.resolve(rest[name] ?? held[name])
  );
  return { now: (name) => held[name] as never, later: later as never };
};

describe("Explore, from the org's sets", () => {
  it('stands at once from what is held, and asks for nothing', () => {
    later.mockClear();
    const data = exploreOf(place({ catalogue, standing, activity }));
    expect(data.shelves).toMatchObject({ topics: { ok: true } });
    expect(data.underWay).toEqual({ ok: true, value: [{ id: 'a' }] });
    expect(later).not.toHaveBeenCalled();
  });

  it('waits for them on a first page, asking for each set once', async () => {
    later.mockClear();
    const data = exploreOf(place({}, { catalogue, standing, activity }));
    expect(await data.shelves).toMatchObject({
      kinds: catalogue.kinds,
      access: standing,
    });
    expect(await data.portals).toEqual({ ok: true, value: [] });
    expect(await data.yours).toEqual({ ok: true, value: [] });
    expect(later.mock.calls.map(([name]) => name).sort()).toEqual([
      'activity',
      'catalogue',
      'standing',
    ]);
  });

  it('calls a part that never came a failed read, never an empty one', async () => {
    const data = exploreOf(place({}));
    const { kinds, topics, access } = (await data.shelves) as ExploreShelves;
    expect(Object.values(kinds)).toEqual([
      { ok: false },
      { ok: false },
      { ok: false },
    ]);
    expect([topics, access, await data.portals, await data.yours]).toEqual(
      Array.from({ length: 4 }, () => ({ ok: false }))
    );
    expect(await data.underWay).toEqual({ ok: false });
  });

  it('never rejects', async () => {
    const data = exploreOf({
      now: () => undefined,
      later: () => Promise.reject(new Error('the line dropped')),
    });
    await expect(Promise.all(Object.values(data))).resolves.toBeDefined();
  });

  describe('on a first page, with reads of its own', () => {
    /** The frame's one piece never comes. */
    const hangs: PlaceSets = {
      now: () => undefined,
      later: () => new Promise(() => {}),
    };
    const topics = { ok: true as const, value: [] };
    const all = { video: read, audio: read, written: read, topics, standing };

    it('stands as soon as its own are in, whatever the frame still waits for', () => {
      const data = exploreOf(hangs, undefined, { in: all, waited: false });
      expect(data.shelves).toMatchObject({
        kinds: { video: read, audio: read, written: read },
        access: standing,
      });
      expect((data.shelves as ExploreShelves).late).toBeUndefined();
    });

    it.each([
      'video',
      'topics',
      'standing',
    ] as const)('waits a while for one that hangs, then stands without it: %s', (part) => {
      const { [part]: _, ...rest } = all;
      const early = exploreOf(hangs, undefined, { in: rest, waited: false });
      expect(early.shelves).toBeInstanceOf(Promise);
      const { shelves } = exploreOf(hangs, undefined, {
        in: rest,
        waited: true,
      });
      expect(shelves).toMatchObject({ late: [part], kinds: { audio: read } });
    });

    it('keeps its shapes while no kind is in, and says no price of a portal that may be theirs', () => {
      const data = exploreOf(hangs, undefined, {
        in: { topics, standing },
        waited: true,
      });
      expect(data.shelves).toBeInstanceOf(Promise);
      expect(data.yours).toEqual({ ok: false });
    });

    it('takes the answer that was read over the one that was not', () => {
      const written = { ...read, total: 9 };
      const { shelves } = exploreOf(
        place({ catalogue, standing, activity }),
        undefined,
        { in: { written }, waited: false }
      );
      expect((shelves as ExploreShelves).kinds.written).toEqual(written);
    });
  });

  it('takes a follow pressed since they were read', () => {
    const data = exploreOf(place({ catalogue, standing, activity }), true);
    expect((data.shelves as ExploreShelves).access).toMatchObject({
      value: { following: true },
    });
  });
});
