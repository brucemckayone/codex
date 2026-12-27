import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { coming } from './coming.svelte';

describe('reads that come in one by one', () => {
  let stop: () => void;
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    stop();
    vi.useRealTimers();
  });

  const open = (first: Record<string, Promise<unknown>> | null) => {
    let reads = $state.raw(first);
    let arrived: ReturnType<typeof coming> | undefined;
    stop = $effect.root(() => {
      arrived = coming(() => reads, 1000);
    });
    flushSync();
    return {
      get now() {
        return { in: arrived?.in, waited: arrived?.waited };
      },
      move: () => {
        reads = null;
        flushSync();
      },
    };
  };

  it('are each there as they land, and one that hangs holds back none', async () => {
    const page = open({
      films: Promise.resolve('films'),
      reads: new Promise(() => {}),
    });
    expect(page.now).toEqual({ in: {}, waited: false });
    await vi.advanceTimersByTimeAsync(10);
    expect(page.now).toEqual({ in: { films: 'films' }, waited: false });
    await vi.advanceTimersByTimeAsync(1000);
    expect(page.now).toEqual({ in: { films: 'films' }, waited: true });
  });

  it('are kept after a move, which brings none, and still land', async () => {
    let land = (_: string) => {};
    const page = open({
      films: Promise.resolve('films'),
      reads: new Promise((done) => {
        land = done;
      }),
    });
    await vi.advanceTimersByTimeAsync(10);
    page.move();
    expect(page.now.in).toEqual({ films: 'films' });
    land('reads');
    await vi.advanceTimersByTimeAsync(10);
    expect(page.now.in).toEqual({ films: 'films', reads: 'reads' });
  });
});
