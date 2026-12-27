/**
 * A portal published, taken off sale, thrown back to what is live, or deleted:
 * each way it can end, and that none of them is called something it isn't.
 */
import type { OpenPortal, PortalDoc } from '@codex/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blankPortal } from '../blank';
import { createDesk, type Desk } from '../desk.svelte';
import { createPublish, type PublishServer } from '../publish-work.svelte';

const LIVE = { ...blankPortal('Quiet water'), line: 'Ten nights' };
const open = (over: Partial<OpenPortal> = {}) =>
  ({ state: 'live', rev: 5, live: LIVE, draft: null, ...over }) as OpenPortal;
const stale = {
  rev: 8,
  did: 'saved' as const,
  by: 'Ana',
  at: '2026-12-27T03:00:00Z',
};

let desk: Desk<PortalDoc>;
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  desk.dispose();
  vi.useRealTimers();
});

function setUp(
  server: Partial<PublishServer>,
  now: {
    state?: OpenPortal['state'];
    changes?: number;
    writeDown?: () => void;
    learn?: (portal: Pick<OpenPortal, 'state'>) => void;
  } = {}
) {
  const send = vi.fn(async (rev: number) => ({
    ok: true as const,
    rev: rev + 1,
  }));
  desk = createDesk<PortalDoc>({ doc: structuredClone(LIVE), rev: 4, send });
  const learn = vi.fn(now.learn);
  const work = createPublish({
    desk,
    server: server as PublishServer,
    state: () => now.state ?? 'live',
    changes: () => now.changes ?? 2,
    liveRev: () => 'live 1',
    writeDown: now.writeDown,
    learn,
  });
  const type = (line: string) =>
    desk.edit((doc) => {
      doc.line = line;
    }, 'line');
  return { work, send, learn, type };
}

describe('publishing', () => {
  it('sends what waits first, and goes on from the revision it is given', async () => {
    const publish = vi.fn(async (rev: number) => ({
      ok: true as const,
      portal: { ...open({ rev: rev + 1 }), notice: null },
    }));
    const { work, send, learn, type } = setUp({ publish });
    type('Eleven nights');
    expect(await work.publish()).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith(5, 'live 1');
    expect(desk.rev).toBe(6);
    expect(learn).toHaveBeenCalledWith(expect.objectContaining({ rev: 6 }));
    expect(work.published).toEqual({
      first: false,
      back: false,
      changes: 2,
      notice: null,
    });
    expect([work.busy, work.trouble]).toEqual([null, null]);
    // The way back is still there: it makes a new draft.
    expect(desk.canUndo).toBe(true);
  });

  it('knows a first time, and one that puts it back on sale', async () => {
    const publish = async () => ({
      ok: true as const,
      portal: { ...open(), notice: { people: 3, from: '2027-01-27' } },
    });
    const first = setUp({ publish }, { state: 'draft', changes: 0 });
    await first.work.publish();
    expect(first.work.published).toMatchObject({
      first: true,
      back: false,
      notice: { people: 3 },
    });
    desk.dispose();
    const off = setUp({ publish }, { state: 'off' });
    await off.work.publish();
    expect(off.work.published).toMatchObject({ first: false, back: true });
  });

  it('pressed again while it is at work does nothing more', async () => {
    let finish: () => void = () => {};
    const publish = vi.fn(
      () =>
        new Promise<never>((_, reject) => {
          finish = () => reject(new Error('x'));
        })
    );
    const { work } = setUp({ publish });
    const one = work.publish();
    await vi.advanceTimersByTimeAsync(0);
    expect(work.busy).toBe('publish');
    expect(await work.publish()).toBe(false);
    expect(await work.sell(false)).toBe(false);
    finish();
    await one;
    expect(publish).toHaveBeenCalledTimes(1);
    expect(work.busy).toBeNull();
  });

  it('that is refused says why, and nothing is called published', async () => {
    const answers = [
      { ok: false as const, needs: ['practice' as const] },
      { ok: false as const, message: 'The monthly price can’t be changed.' },
    ];
    const { work, learn } = setUp({ publish: async () => answers.shift()! });
    expect(await work.publish()).toBe(false);
    expect(work.trouble).toEqual({
      act: 'publish',
      why: 'needs',
      needs: ['practice'],
    });
    await work.publish();
    expect(work.trouble).toEqual({
      act: 'publish',
      why: 'refused',
      message: 'The monthly price can’t be changed.',
    });
    expect(work.published).toBeNull();
    expect(learn).not.toHaveBeenCalled();
    expect(desk.rev).toBe(4);
  });

  it('that was refused is over once the draft is another, or what it wanted is there', async () => {
    const answers = [
      { ok: false as const, message: 'The monthly price can’t be changed.' },
      { ok: false as const, needs: ['practice' as const] },
    ];
    const { work, type } = setUp({ publish: async () => answers.shift()! });
    await work.publish();
    expect(work.trouble).not.toBeNull();
    // On another step, where nobody sees this one.
    type('Eleven nights');
    expect(work.trouble).toBeNull();
    await work.publish();
    expect(work.trouble).not.toBeNull();
    work.mended();
    expect(work.trouble).toBeNull();
  });

  it('over something that was changed meanwhile is not done, and what is there now is told', async () => {
    const reopened = open({ rev: 4, liveRev: 'live 2' });
    const { work, learn, type } = setUp({
      publish: async () => ({ ok: false, reopened }),
    });
    expect(await work.publish()).toBe(false);
    expect(learn).toHaveBeenCalledWith(reopened);
    expect(work.trouble).toEqual({ act: 'publish', why: 'moved' });
    expect(work.published).toBeNull();
    // Their own words stand, and are saved as before.
    expect(desk.rev).toBe(4);
    expect(desk.stale).toBeNull();
    type('Eleven nights');
    expect(work.trouble).toBeNull();
  });

  it.each([
    ['live', 'off', 'taken-off'],
    ['off', 'live', 'put-back'],
  ] as const)('over one that was %s and is %s by now says that', async (was, is, why) => {
    // As in the maker: what is learnt is what the portal is from then on.
    const now: NonNullable<Parameters<typeof setUp>[1]> = { state: was };
    now.learn = ({ state }) => {
      now.state = state;
    };
    const { work, learn } = setUp(
      { publish: async () => ({ ok: false, reopened: open({ state: is }) }) },
      now
    );
    expect(await work.publish()).toBe(false);
    expect(work.trouble).toEqual({ act: 'publish', why });
    expect(learn).toHaveBeenCalledTimes(1);
  });

  it('writes down first what only this screen knows, and sends it', async () => {
    const seen: string[] = [];
    const { work, send } = setUp(
      {
        publish: async () => {
          seen.push('publish');
          return { ok: false };
        },
      },
      {
        writeDown: () =>
          desk.learn((doc) => {
            doc.page = 'through';
          }),
      }
    );
    send.mockImplementation((async (rev: number, doc: PortalDoc) => {
      seen.push(`save ${doc.page}`);
      return { ok: true, rev: rev + 1 };
    }) as never);
    await work.publish();
    expect(seen).toEqual(['save through', 'publish']);
    // Nothing they did, so nothing to undo.
    expect(desk.canUndo).toBe(false);
  });

  it('without an answer is not called failed: nobody knows, and the same is asked again', async () => {
    const publish = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({
        ok: true,
        portal: { ...open({ rev: 5 }), notice: null },
      });
    const { work, type } = setUp({ publish });
    await work.publish();
    expect(work.trouble).toEqual({ act: 'publish', why: 'unknown' });
    // It may be live by now, whatever is written next.
    type('Eleven nights');
    work.mended();
    expect(work.trouble).toMatchObject({ why: 'unknown' });
    expect(await work.publish()).toBe(true);
    expect(publish.mock.calls).toEqual([
      [4, 'live 1'],
      [4, 'live 1'],
    ]);
    expect(work.trouble).toBeNull();
  });

  it('after somebody else’s is said by the draft, and by nothing here', async () => {
    const { work } = setUp({ publish: async () => ({ ok: false, stale }) });
    await work.publish();
    expect(desk.stale).toEqual(stale);
    expect(work.trouble).toBeNull();
  });

  it('is not asked while somebody else’s version waits for an answer', async () => {
    const publish = vi.fn(async () => ({ ok: false as const, stale }));
    const { work } = setUp({ publish });
    await work.publish();
    // Nothing of theirs is unsaved, and still it would be refused again.
    expect(await work.publish()).toBe(false);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(work.trouble).toBeNull();
    desk.dispose();
    // Or it is found out by the save that goes first.
    const other = setUp({ publish });
    other.send.mockResolvedValueOnce({ ok: false, stale } as never);
    other.type('Eleven nights');
    await other.work.publish();
    expect(publish).toHaveBeenCalledTimes(1);
    expect(desk.stale).toEqual(stale);
    expect(other.work.trouble).toBeNull();
  });

  it('is not begun when the last words could not be saved', async () => {
    const publish = vi.fn();
    const { work, send, type } = setUp({ publish });
    send.mockResolvedValueOnce({ ok: false } as never);
    type('Eleven nights');
    await work.publish();
    expect(publish).not.toHaveBeenCalled();
    expect(work.trouble).toEqual({ act: 'publish', why: 'unsent' });
    // The network is back, and it is sent by itself.
    await desk.flush();
    expect(work.trouble).toBeNull();
  });
});

describe('throwing the changes away', () => {
  it('goes back to what visitors have, and gives them back for an undo', async () => {
    const discard = vi.fn(async () => ({
      ok: true as const,
      portal: open({ rev: 0 }),
    }));
    const { work, type } = setUp({ discard });
    type('Eleven nights');
    const mine = await work.discard();
    expect(discard).toHaveBeenCalledWith(5);
    expect(desk.doc.line).toBe('Ten nights');
    expect(desk.rev).toBe(0);
    expect(desk.leftBehind).toBeNull();
    expect(mine?.line).toBe('Eleven nights');
  });

  it('that is refused leaves every word', async () => {
    const { work, type } = setUp({
      discard: async () => ({ ok: false, message: 'No' }),
    });
    type('Eleven nights');
    expect(await work.discard()).toBeNull();
    expect(desk.doc.line).toBe('Eleven nights');
    expect(work.trouble).toMatchObject({ act: 'discard', why: 'refused' });
  });
});

describe('sale, the landing page, and deleting', () => {
  it('each tells what it became, and touches no word of the draft', async () => {
    const { work, learn, type, send } = setUp({
      sell: async (on) => ({
        ok: true,
        state: on ? 'live' : 'off',
        pageUp: true,
        liveRev: 'live 2',
      }),
      show: async (onFront) => ({ ok: true, onFront }),
      remove: async () => ({ ok: true }),
    });
    type('Eleven nights');
    expect(await work.sell(false)).toBe(true);
    expect(learn).toHaveBeenLastCalledWith({
      state: 'off',
      pageUp: true,
      liveRev: 'live 2',
    });
    expect(await work.show(true)).toBe(true);
    expect(learn).toHaveBeenLastCalledWith({ onFront: true });
    expect(await work.remove()).toBe(true);
    expect(send).not.toHaveBeenCalled();
    expect(desk.doc.line).toBe('Eleven nights');
  });

  it('a delete that is refused says who has it, and who is only at the checkout', async () => {
    const nobody = { bought: 0, given: 0, monthly: 0, members: 0 };
    const none = { monthly: 0, yearly: 0 };
    const inUse = [
      { inside: nobody, payers: none, checkout: true },
      { inside: { ...nobody, bought: 1 }, payers: none, checkout: true },
    ];
    const { work, learn } = setUp({
      remove: async () => ({
        ok: false,
        message: 'Somebody has it',
        inUse: inUse.shift(),
      }),
    });
    expect(await work.remove()).toBe(false);
    expect(work.trouble).toEqual({ act: 'delete', why: 'checkout' });
    await work.remove();
    expect(work.trouble).toMatchObject({
      why: 'refused',
      message: 'Somebody has it',
    });
    expect(learn).toHaveBeenLastCalledWith({
      inside: { ...nobody, bought: 1 },
      payers: none,
    });
  });

  it('one that is refused or lost says which it was', async () => {
    const { work } = setUp({
      sell: async () => ({ ok: false, needs: ['way_in'] }),
      remove: () => Promise.reject(new Error('gone')),
    });
    await work.sell(true);
    expect(work.trouble).toMatchObject({ act: 'on', why: 'needs' });
    await work.remove();
    expect(work.trouble).toEqual({ act: 'delete', why: 'unknown' });
  });
});
