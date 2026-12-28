/**
 * A cover on its way: the photograph is kept before it is drawn, and nothing
 * that comes late lands on another picture.
 */
import type { PortalDoc } from '@codex/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blankPortal } from '../blank';
import { type CoverOptions, createCover } from '../cover.svelte';
import { createDesk } from '../desk.svelte';

vi.mock('$lib/portals/engraving/draw-cover', () => ({ drawCover: vi.fn() }));

beforeEach(() => {
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:${++n}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.restoreAllMocks());

const later = <T>() => {
  let answer: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => {
    answer = resolve;
  });
  return { promise, answer };
};
const DRAWINGS = { paper: 'data:p', dark: 'data:d' };
const file = (name = 'a.jpg') => new File(['x'], name, { type: 'image/jpeg' });
const kept = (key: string) => ({
  ok: true as const,
  picture: { key, w: 1600, h: 1000, address: `/cdn/${key}/md.webp` },
});

function start(over: Partial<CoverOptions> = {}, doc: Partial<PortalDoc> = {}) {
  const desk = createDesk<PortalDoc>({
    doc: { ...blankPortal('Ash'), ...doc },
    rev: 1,
    send: async (rev) => ({ ok: true, rev: rev + 1 }),
  });
  const addresses: Record<string, string> = {};
  const server = {
    keepPicture: vi.fn(async (_: File) => kept('k1')),
    keepDrawings: vi.fn(async () => ({ ok: true as const, drawn: 'ink1-aa' })),
  };
  const draw = vi.fn(async () => ({ ok: true as const, drawings: DRAWINGS }));
  const cover = createCover({
    desk,
    server: server as never,
    draws: true,
    onaddress: (key, address) => {
      addresses[key] = address;
    },
    addressOf: (key) => addresses[key],
    shrink: async (f) => f,
    draw,
    ...over,
  });
  return { desk, addresses, server, draw, cover };
}

describe('a picture', () => {
  it('is kept and named by the draft before it is drawn, and then has its drawings', async () => {
    const drawing = later<{ ok: true; drawings: typeof DRAWINGS }>();
    const { cover, desk, addresses, server, draw } = start({
      draw: () => drawing.promise,
    });
    const done = cover.choose(file());
    expect(cover.step).toBe('sending');
    await vi.waitFor(() => expect(cover.step).toBe('drawing'));
    expect(desk.doc.cover).toEqual({
      key: 'k1',
      w: 1600,
      h: 1000,
      drawn: null,
    });
    expect(addresses.k1).toBe('/cdn/k1/md.webp');
    expect(cover.picked).toBe('blob:1');
    expect(draw).not.toHaveBeenCalled();
    drawing.answer({ ok: true, drawings: DRAWINGS });
    await done;
    expect(server.keepDrawings).toHaveBeenCalledWith({
      key: 'k1',
      inks: 'ink1',
      ...DRAWINGS,
    });
    expect(desk.doc.cover?.drawn).toBe('ink1-aa');
    expect([cover.step, cover.trouble, cover.fresh]).toEqual([
      null,
      null,
      true,
    ]);
  });

  it('is only kept where the space’s pages show no drawings', async () => {
    const { cover, desk, server, draw } = start({ draws: false });
    await cover.choose(file());
    expect(desk.doc.cover?.key).toBe('k1');
    expect(draw).not.toHaveBeenCalled();
    expect(server.keepDrawings).not.toHaveBeenCalled();
    expect(cover.step).toBeNull();
  });

  it('that could not be kept leaves the one that was there, and says why', async () => {
    const was = { key: 'old', w: 1, h: 1, drawn: null };
    const { cover, desk, server } = start({}, { cover: was });
    server.keepPicture.mockResolvedValueOnce({
      ok: false,
      message: 'Too large',
    } as never);
    await cover.choose(file());
    expect(cover.trouble).toEqual({ why: 'unsent', message: 'Too large' });
    expect(cover.picked).toBeNull();
    server.keepPicture.mockRejectedValueOnce(new Error('offline'));
    await cover.choose(file());
    expect(cover.trouble).toEqual({ why: 'unsent', message: undefined });
    expect(desk.doc.cover).toEqual(was);
    expect(desk.canUndo).toBe(false);
  });
});

describe('a second picture, chosen while the first is still on its way', () => {
  it('is the one that stays, whichever comes last', async () => {
    const slow = later<ReturnType<typeof kept>>();
    const { cover, desk, server, addresses } = start({ draws: false });
    server.keepPicture.mockReturnValueOnce(slow.promise);
    const one = cover.choose(file());
    await vi.waitFor(() => expect(server.keepPicture).toHaveBeenCalled());
    server.keepPicture.mockResolvedValueOnce(kept('k2'));
    await cover.choose(file('b.jpg'));
    slow.answer(kept('k1'));
    await one;
    expect(desk.doc.cover?.key).toBe('k2');
    expect(Object.keys(addresses)).toEqual(['k2']);
  });
});

describe('a drawing', () => {
  it('that fails leaves the picture, and can be asked for again', async () => {
    const draw = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, why: 'undrawn' })
      .mockResolvedValueOnce({ ok: true, drawings: DRAWINGS });
    const { cover, desk } = start({ draw });
    await cover.choose(file());
    expect(cover.trouble).toEqual({ why: 'undrawn' });
    expect(desk.doc.cover?.key).toBe('k1');
    await cover.draw();
    expect(draw).toHaveBeenLastCalledWith('/cdn/k1/lg.webp');
    expect(cover.trouble).toBeNull();
    expect(desk.doc.cover?.drawn).toBe('ink1-aa');
  });

  it('that comes late never lands on another picture, nor on none', async () => {
    const first = later<{ ok: true; drawings: typeof DRAWINGS }>();
    const draw = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValue({ ok: true, drawings: DRAWINGS });
    const { cover, desk, server } = start({ draw });
    const one = cover.choose(file());
    await vi.waitFor(() => expect(cover.step).toBe('drawing'));
    server.keepPicture.mockResolvedValueOnce(kept('k2'));
    server.keepDrawings.mockResolvedValueOnce({ ok: true, drawn: 'ink1-bb' });
    await cover.choose(file('b.jpg'));
    first.answer({ ok: true, drawings: DRAWINGS });
    await one;
    expect(server.keepDrawings).toHaveBeenCalledTimes(1);
    expect(desk.doc.cover).toMatchObject({ key: 'k2', drawn: 'ink1-bb' });

    const third = later<{ ok: true; drawings: typeof DRAWINGS }>();
    draw.mockReturnValueOnce(third.promise);
    const last = cover.choose(file('c.jpg'));
    await vi.waitFor(() => expect(cover.step).toBe('drawing'));
    cover.takeOff();
    expect(cover.step).toBeNull();
    third.answer({ ok: true, drawings: DRAWINGS });
    await last;
    expect(desk.doc.cover).toBeNull();
  });

  it('is no step of the creator’s: one undo takes the picture back, and a redo brings both', async () => {
    const { cover, desk } = start();
    await cover.choose(file());
    desk.undo();
    expect(desk.doc.cover).toBeNull();
    expect(desk.canUndo).toBe(false);
    desk.redo();
    expect(desk.doc.cover).toMatchObject({ key: 'k1', drawn: 'ink1-aa' });
  });

  it('is of its own picture alone: the one before it, which an undo brings back, has none', async () => {
    const was = { key: 'old', w: 1, h: 1, drawn: null };
    const { cover, desk } = start({}, { cover: was });
    await cover.choose(file());
    expect(desk.doc.cover?.drawn).toBe('ink1-aa');
    desk.undo();
    expect(desk.doc.cover).toEqual(was);
  });

  it('kept while its picture was undone is still there when that comes back', async () => {
    const keeping = later<{ ok: true; drawn: string }>();
    const { cover, desk, server } = start();
    server.keepDrawings.mockReturnValueOnce(keeping.promise as never);
    const done = cover.choose(file());
    await vi.waitFor(() => expect(cover.step).toBe('keeping'));
    desk.undo();
    keeping.answer({ ok: true, drawn: 'ink1-aa' });
    await done;
    expect(desk.doc.cover).toBeNull();
    desk.redo();
    expect(desk.doc.cover?.drawn).toBe('ink1-aa');
  });
});

describe('an old page’s first picture', () => {
  const FIRST = { key: 'old', w: 1200, h: 800 };
  const COVER = { key: 'k0', w: 10, h: 10, drawn: 'ink1-00' };

  it('becomes the portal’s, with drawings of its own, in one step', async () => {
    const { cover, desk, server, draw, addresses } = start(
      {},
      { cover: COVER, firstPicture: FIRST }
    );
    addresses.old = '/cdn/old/md.webp';
    await cover.takeFirst();
    expect(desk.doc.cover).toEqual({ ...FIRST, drawn: 'ink1-aa' });
    expect(desk.doc.firstPicture).toBeNull();
    expect(draw).toHaveBeenCalledTimes(1);
    expect(server.keepDrawings).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'old' })
    );
    desk.undo();
    expect(desk.doc.cover).toEqual(COVER);
    expect(desk.doc.firstPicture).toEqual(FIRST);
  });

  it('is not drawn where no page shows drawings, and nothing happens without one', async () => {
    const { cover, desk, draw, addresses } = start(
      { draws: false },
      { firstPicture: FIRST }
    );
    addresses.old = '/cdn/old/md.webp';
    await cover.takeFirst();
    expect(desk.doc.cover).toEqual({ ...FIRST, drawn: null });
    expect(draw).not.toHaveBeenCalled();
    await cover.takeFirst();
    expect(desk.doc.cover?.key).toBe('old');
  });
});
