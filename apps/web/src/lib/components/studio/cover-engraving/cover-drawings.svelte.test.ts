/**
 * The queue that draws covers. The drawing and the server are stand-ins; what
 * is proved is the order, the waits and what is never sent.
 */
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const media = vi.hoisted(() => new Map<string, unknown>());
const drawCover = vi.hoisted(() => vi.fn());
const send = vi.hoisted(() => vi.fn());
const read = vi.hoisted(() => vi.fn());

vi.mock('$lib/portals/engraving/draw-cover', () => ({ drawCover }));
vi.mock('$lib/remote/journeys.remote', () => ({
  getJourneySellMedia: ({ pageId }: { pageId: string }) => {
    read(pageId);
    return { pageId };
  },
  uploadCoverEngraving: send,
}));
vi.mock('$lib/remote/query-result', () => ({
  readFreshQuery: async ({ pageId }: { pageId: string }) => {
    const value = media.get(pageId);
    if (value instanceof Error) throw value;
    return value ?? null;
  },
}));

const PAIR = { paper: 'data:image/png;P', dark: 'data:image/png;D' };
const KEPT = { paper: 'p.webp', dark: 'd.webp', inks: 'ink1' };

const cover = (key: string, coverEngraving: unknown = null) => ({
  coverKey: key,
  coverImageUrl: `https://cdn.test/${key}/lg.webp`,
  coverEngraving,
});

/** A promise and the hand that settles it. */
function held<T>() {
  let settle!: (value: T) => void;
  const promise = new Promise<T>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

const turn = () => vi.advanceTimersByTimeAsync(0);

const { coverDrawings } = await import('./cover-drawings.svelte');

beforeEach(() => {
  vi.useFakeTimers();
  media.clear();
  for (const mock of [drawCover, send, read]) mock.mockReset();
  drawCover.mockResolvedValue({ ok: true, drawings: PAIR });
  send.mockResolvedValue({ ok: true, coverEngraving: KEPT });
});

afterEach(() => {
  // There is one queue for the whole tab, so each test leaves it as it was.
  for (const id of ['a', 'b', 'c']) coverDrawings.forget(id);
  coverDrawings.clearRun();
  vi.useRealTimers();
});

describe('one cover', () => {
  test('is drawn from its largest picture and sent with its own key', async () => {
    media.set('a', cover('cover/800x600-1'));
    const outcome = await coverDrawings.draw('a');

    expect(outcome).toEqual({ ok: true, coverEngraving: KEPT });
    expect(drawCover).toHaveBeenCalledWith(
      expect.stringMatching(
        /^https:\/\/cdn\.test\/cover\/800x600-1\/(xl|lg)\.webp$/
      )
    );
    expect(send).toHaveBeenCalledWith({
      pageId: 'a',
      coverKey: 'cover/800x600-1',
      inks: 'ink1',
      ...PAIR,
    });
    expect(coverDrawings.step('a')).toBeNull();
    expect(coverDrawings.failure('a')).toBeNull();
  });

  test('already drawn in these inks: nothing is drawn or sent', async () => {
    media.set('a', cover('k', KEPT));
    expect(await coverDrawings.draw('a')).toEqual({
      ok: true,
      coverEngraving: KEPT,
    });
    expect(drawCover).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  test('drawn in older inks: drawn again', async () => {
    media.set('a', cover('k', { ...KEPT, inks: 'ink0' }));
    await coverDrawings.draw('a');
    expect(send).toHaveBeenCalledTimes(1);
  });

  test('no cover: nothing to draw, and no failure', async () => {
    media.set('a', { coverKey: null, coverImageUrl: null });
    expect(await coverDrawings.draw('a')).toEqual({
      ok: true,
      coverEngraving: null,
    });
    expect(drawCover).not.toHaveBeenCalled();
  });

  test('told to wait, it waits and sends the same pair', async () => {
    media.set('a', cover('k'));
    send.mockResolvedValueOnce({ ok: false, why: 'busy', message: 'wait' });
    const outcome = coverDrawings.draw('a');
    await turn();
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await outcome).toEqual({ ok: true, coverEngraving: KEPT });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
    expect(drawCover).toHaveBeenCalledTimes(1);
  });

  test('told to wait for over a minute, it stops asking and says so', async () => {
    media.set('a', cover('k'));
    send.mockResolvedValue({ ok: false, why: 'busy', message: 'wait' });
    const outcome = coverDrawings.draw('a');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(await outcome).toEqual({ ok: false, failure: { why: 'busy' } });
    expect(send).toHaveBeenCalledTimes(5);
    expect(coverDrawings.failure('a')).toEqual({ why: 'busy' });
  });

  test('its cover changed meanwhile: the new one is read, drawn and sent', async () => {
    media.set('a', cover('old'));
    send.mockImplementationOnce(async () => {
      media.set('a', cover('new'));
      return { ok: false, why: 'changed', message: 'changed' };
    });
    expect((await coverDrawings.draw('a')).ok).toBe(true);
    expect(drawCover.mock.calls.map(([url]) => url)).toEqual([
      expect.stringContaining('/old/'),
      expect.stringContaining('/new/'),
    ]);
    expect(send.mock.calls[1]?.[0]).toMatchObject({ coverKey: 'new' });
  });

  test.each([
    'unreadable',
    'undrawn',
  ] as const)('%s: nothing is sent, and it can be tried again', async (why) => {
    media.set('a', cover('k'));
    drawCover.mockResolvedValueOnce({ ok: false, why });
    expect(await coverDrawings.draw('a')).toEqual({
      ok: false,
      failure: { why },
    });
    expect(send).not.toHaveBeenCalled();
    expect(coverDrawings.failure('a')).toEqual({ why });

    expect((await coverDrawings.draw('a')).ok).toBe(true);
    expect(coverDrawings.failure('a')).toBeNull();
  });

  test('refused: the server’s own words are kept', async () => {
    media.set('a', cover('k'));
    send.mockResolvedValue({ ok: false, why: 'refused', message: 'Too big.' });
    expect(await coverDrawings.draw('a')).toEqual({
      ok: false,
      failure: { why: 'refused', message: 'Too big.' },
    });
  });

  test.each([
    'read',
    'send',
  ] as const)('no answer to the %s: it says so, and the next one still goes', async (which) => {
    media.set('a', which === 'read' ? new Error('offline') : cover('k'));
    media.set('b', cover('k'));
    if (which === 'send') send.mockRejectedValueOnce(new Error('offline'));
    const first = coverDrawings.draw('a');
    const second = coverDrawings.draw('b');
    expect(await first).toEqual({ ok: false, failure: { why: 'unsent' } });
    expect((await second).ok).toBe(true);
  });
});

describe('several', () => {
  test('two asked for together are drawn one after the other', async () => {
    media.set('a', cover('a'));
    media.set('b', cover('b'));
    const first = held<unknown>();
    drawCover.mockReturnValueOnce(first.promise);
    const a = coverDrawings.draw('a');
    const b = coverDrawings.draw('b');
    await turn();
    expect(coverDrawings.step('a')).toBe('drawing');
    expect(coverDrawings.step('b')).toBe('waiting');
    expect(drawCover).toHaveBeenCalledTimes(1);

    first.settle({ ok: true, drawings: PAIR });
    await Promise.all([a, b]);
    expect(drawCover).toHaveBeenCalledTimes(2);
  });

  test('a new cover chosen while the last one is being kept is drawn too', async () => {
    media.set('a', cover('old'));
    const sending = held<unknown>();
    send.mockReturnValueOnce(sending.promise);
    const first = coverDrawings.draw('a');
    await turn();
    expect(coverDrawings.step('a')).toBe('keeping');

    media.set('a', cover('new'));
    const second = coverDrawings.draw('a');
    sending.settle({ ok: true, coverEngraving: { ...KEPT, paper: 'old' } });

    expect(await second).toEqual({ ok: true, coverEngraving: KEPT });
    expect(await first).toEqual(await second);
    expect(send.mock.calls[1]?.[0]).toMatchObject({ coverKey: 'new' });
  });
});

describe('a run', () => {
  const portals = ['a', 'b', 'c'].map((id) => ({
    id,
    title: id.toUpperCase(),
  }));
  beforeEach(() => {
    for (const { id } of portals) media.set(id, cover(id));
  });

  test('draws them all, and says which it is on', async () => {
    const first = held<unknown>();
    drawCover.mockReturnValueOnce(first.promise);
    const all = coverDrawings.drawAll(portals);
    await turn();
    expect(coverDrawings.run).toMatchObject({ total: 3, done: 0, now: 'A' });
    expect(coverDrawings.running).toBe(true);

    first.settle({ ok: true, drawings: PAIR });
    await all;
    flushSync();
    expect(coverDrawings.run).toEqual({
      total: 3,
      done: 3,
      now: null,
      failed: [],
    });
    expect(coverDrawings.running).toBe(false);
  });

  test('one that can’t be read is named, and the rest are drawn', async () => {
    drawCover.mockResolvedValueOnce({ ok: false, why: 'unreadable' });
    await coverDrawings.drawAll(portals);
    expect(coverDrawings.run).toMatchObject({
      done: 2,
      failed: [{ id: 'a', title: 'A', failure: { why: 'unreadable' } }],
    });
  });

  test('the server gone: it ends there instead of failing each one', async () => {
    send.mockRejectedValue(new Error('offline'));
    await coverDrawings.drawAll(portals);
    expect(drawCover).toHaveBeenCalledTimes(1);
    expect(coverDrawings.run?.failed).toHaveLength(1);
  });

  test('stopped: the one it is on is finished and kept, and no more', async () => {
    const first = held<unknown>();
    drawCover.mockReturnValueOnce(first.promise);
    const all = coverDrawings.drawAll(portals);
    await turn();
    coverDrawings.stop();
    expect(coverDrawings.stopping).toBe(true);
    first.settle({ ok: true, drawings: PAIR });
    await all;
    expect(send).toHaveBeenCalledTimes(1);
    expect(coverDrawings.run).toMatchObject({ done: 1, now: null });
    expect(coverDrawings.stopping).toBe(false);
  });

  test('a second press while it runs starts nothing', async () => {
    const all = coverDrawings.drawAll(portals);
    await coverDrawings.drawAll(portals);
    await all;
    expect(drawCover).toHaveBeenCalledTimes(3);
  });

  test('a finished run can be put away, and a going one can’t', async () => {
    const all = coverDrawings.drawAll(portals);
    coverDrawings.clearRun();
    expect(coverDrawings.running).toBe(true);
    await all;
    coverDrawings.clearRun();
    expect(coverDrawings.run).toBeNull();
  });
});
