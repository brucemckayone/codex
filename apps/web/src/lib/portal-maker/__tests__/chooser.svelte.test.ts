/** What the chooser asks, and what it makes of the answers, whatever order they come in. */
import type { PortalPiece } from '@codex/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createChooser } from '../chooser.svelte';
import type { PieceQuery } from '../pieces.svelte';

const piece = (id: string): PortalPiece => ({
  id,
  title: id,
  kind: 'video',
  minutes: 1,
  picture: null,
  published: true,
  free: false,
  portalsOnly: false,
  inPortals: [],
});
const ids = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => piece(`p${from + i}`));
const settle = () => vi.advanceTimersByTimeAsync(0);

type Answer = Awaited<ReturnType<Parameters<typeof createChooser>[0]>>;
function open() {
  const waiting: ((answer: Answer | Error) => void)[] = [];
  const find = vi.fn(
    (_: PieceQuery) =>
      new Promise<Answer>((yes, no) => {
        waiting.push((a) => (a instanceof Error ? no(a) : yes(a)));
      })
  );
  const chooser = createChooser(find);
  const answer = async (n: number, pieces: PortalPiece[], total: number) => {
    waiting[n]?.({ ok: true, pieces, total });
    await settle();
  };
  return { chooser, find, waiting, answer };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the chooser', () => {
  it('reads 24 at a time, and shows none twice', async () => {
    const { chooser, find, answer } = open();
    void chooser.start();
    expect(chooser.step).toBe('reading');
    await answer(0, ids(0, 24), 50);
    expect(chooser.found).toHaveLength(24);
    expect(chooser.more).toBe(24);
    void chooser.showMore();
    expect(find.mock.lastCall?.[0]).toMatchObject({ page: 2 });
    await answer(1, ids(23, 24), 51);
    expect(chooser.found).toHaveLength(47);
    expect(chooser.more).toBe(4);
    expect(chooser.narrowed).toBe(false);
  });

  it('asks once the typing stops, and not for a letter or two', async () => {
    const { chooser, find, answer } = open();
    void chooser.start();
    await answer(0, ids(0, 3), 3);
    chooser.find('Sa');
    vi.advanceTimersByTime(1000);
    expect(find).toHaveBeenCalledTimes(1);
    expect(chooser.found).toHaveLength(3);
    chooser.find('Sal');
    chooser.find(' Salt ');
    vi.advanceTimersByTime(1000);
    expect(find).toHaveBeenCalledTimes(2);
    expect(find.mock.lastCall?.[0]).toEqual({
      q: 'Salt',
      kind: null,
      unused: false,
      page: 1,
    });
    // Emptied again, everything is asked for.
    chooser.find('');
    vi.advanceTimersByTime(1000);
    expect(find.mock.lastCall?.[0]).toMatchObject({ q: '' });
  });

  it('lets go of an answer to a question nobody asks any more', async () => {
    const { chooser, answer } = open();
    void chooser.start();
    chooser.pickKind('audio');
    await answer(1, ids(100, 1), 1);
    await answer(0, ids(0, 24), 50);
    expect(chooser.found.map((p) => p.id)).toEqual(['p100']);
    expect(chooser.total).toBe(1);
    chooser.stop();
    chooser.onlyUnused(true);
    expect(chooser.narrowed).toBe(true);
  });

  it('takes a kind off by the same press', () => {
    const { chooser, find } = open();
    chooser.pickKind('audio');
    chooser.pickKind('audio');
    expect(find.mock.calls.map(([q]) => q.kind)).toEqual(['audio', null]);
  });

  it.each([
    ['a refusal', { ok: false } as Answer],
    ['no connection', new Error('no connection')],
  ])('says it failed after %s, keeps what it had, and asks the same again', async (_, bad) => {
    const { chooser, find, waiting, answer } = open();
    void chooser.start();
    await answer(0, ids(0, 24), 50);
    void chooser.showMore();
    waiting[1]?.(bad);
    await settle();
    expect(chooser.step).toBe('failed');
    expect(chooser.found).toHaveLength(24);
    void chooser.again();
    expect(find.mock.lastCall?.[0]).toMatchObject({ page: 2 });
  });
});
