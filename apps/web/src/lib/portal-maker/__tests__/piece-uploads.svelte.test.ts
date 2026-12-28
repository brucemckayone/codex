/**
 * A file on its way into a portal, against a stand-in queue and server. The one
 * thing that must never happen: that a practice is published while everybody
 * could open it.
 */
import { flushSync } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { createUploader, type UploadDeps } from '../piece-uploads.svelte';

type Row = {
  key: string;
  id: string | null;
  status: string;
  progress: number;
  mediaType: 'video' | 'audio';
};
const settle = async () => {
  // Longer than the longest run of requests takes to be answered.
  for (let i = 0; i < 40; i += 1) await Promise.resolve();
  flushSync();
};

function open(over: Partial<UploadDeps> = {}) {
  const queue = $state<{ items: Row[] }>({ items: [] });
  const calls: string[] = [];
  let settled!: (plays: boolean) => void;
  const unwatch = vi.fn();
  const did =
    <T>(name: string, answer: T) =>
    async (...args: unknown[]) => {
      calls.push(
        [name, ...args.filter((a) => typeof a === 'string')].join(' ')
      );
      return answer;
    };
  const deps: UploadDeps = {
    queue: {
      get items() {
        return queue.items as never;
      },
      add: () => {
        queue.items.push({
          key: 'k',
          id: null,
          status: 'queued',
          progress: 0,
          mediaType: 'audio',
        });
        return ['k'];
      },
    },
    draft: did('draft', 'c1'),
    close: did('close', null),
    attach: did('attach', null),
    publishWhenReady: did('publish', null),
    discard: did('discard', null),
    watch: vi.fn((_, told) => {
      settled = told;
      return unwatch;
    }),
    read: vi.fn(async () => ({
      minutes: 11,
      picture: 'http://cdn/p.webp',
      published: true,
    })),
    reason: (error) => (error as { said?: string }).said,
    unplayable: 'It can’t be played.',
    unmade: 'It can’t be put there.',
    wait: async () => {},
    ...over,
  };
  const hear = {
    made: vi.fn(),
    sent: vi.fn(),
    settling: vi.fn(),
    ready: vi.fn(),
    stopped: vi.fn(),
  };
  createUploader(deps)(new File(['x'], 'a.mp3'), 'Walking back', hear);
  flushSync();
  const start = (fact: Partial<Row>) => {
    Object.assign(queue.items[0] as Row, fact);
    flushSync();
  };
  const row = async (fact: Partial<Row>) => {
    start(fact);
    await settle();
  };
  return {
    deps,
    calls,
    hear,
    start,
    row,
    unwatch,
    settled: async (plays: boolean) => {
      settled(plays);
      await settle();
      await settle();
    },
    drop: async () => {
      queue.items = [];
      flushSync();
      await settle();
    },
  };
}

describe('a file on its way', () => {
  it('is closed before it is published, and ready once it plays', async () => {
    const { calls, hear, row, settled, deps } = open();
    await row({ status: 'uploading', id: 'm1', progress: 4 });
    expect(calls).toEqual(['draft', 'close c1', 'publish c1']);
    expect(hear.made).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'c1',
        title: 'Walking back',
        kind: 'audio',
        published: false,
        free: false,
      })
    );
    await row({ progress: 60 });
    expect(hear.sent).toHaveBeenLastCalledWith(60);
    await row({ status: 'done' });
    expect(hear.settling).toHaveBeenCalled();
    expect(hear.ready).not.toHaveBeenCalled();
    await settled(true);
    expect(deps.read).toHaveBeenCalledWith('c1', 'm1');
    expect(hear.ready).toHaveBeenCalledWith({
      minutes: 11,
      picture: 'http://cdn/p.webp',
      published: true,
    });
    expect(hear.stopped).not.toHaveBeenCalled();
  });

  it('is never published when it could not be closed', async () => {
    const { calls, hear, row } = open({
      close: async () => {
        throw { said: 'Not yours to change.' };
      },
    });
    await row({ status: 'uploading', id: 'm1' });
    expect(calls).toEqual(['draft']);
    expect(hear.made).not.toHaveBeenCalled();
    expect(hear.stopped).toHaveBeenCalledWith('Not yours to change.');
  });

  it('is in its stage even when its publishing was refused', async () => {
    const { hear, row, settled } = open({
      publishWhenReady: async () => {
        throw new Error('payouts');
      },
      read: async () => ({ minutes: 11, picture: null, published: false }),
    });
    await row({ status: 'uploading', id: 'm1' });
    expect(hear.made).toHaveBeenCalledTimes(1);
    expect(hear.stopped).not.toHaveBeenCalled();
    await settled(true);
    expect(hear.ready).toHaveBeenCalledWith(
      expect.objectContaining({ published: false })
    );
  });

  it('is looked for three times at the most', async () => {
    const read = vi.fn(async () => {
      throw new Error('no connection');
    });
    const { hear, row, settled } = open({ read });
    await row({ status: 'done', id: 'm1' });
    await settled(true);
    expect(read).toHaveBeenCalledTimes(3);
    expect(hear.ready).not.toHaveBeenCalled();
    expect(hear.stopped).toHaveBeenCalledTimes(1);
  });

  it('that will never play says so', async () => {
    const { hear, row, settled } = open();
    await row({ status: 'done', id: 'm1' });
    await settled(false);
    expect(hear.stopped).toHaveBeenCalledWith('It can’t be played.');
    expect(hear.ready).not.toHaveBeenCalled();
  });

  it('that failed and is tried again stays the one piece', async () => {
    const { calls, hear, row, unwatch } = open();
    await row({ status: 'uploading', id: 'm1' });
    await row({ status: 'error' });
    expect(hear.stopped).toHaveBeenCalledTimes(1);
    await row({ status: 'queued', id: null });
    await row({ status: 'uploading', id: 'm2', progress: 1 });
    expect(unwatch).toHaveBeenCalled();
    expect(calls.slice(3)).toEqual(['attach c1 m2', 'publish c1']);
    expect(hear.made).toHaveBeenCalledTimes(1);
  });

  it('that is cancelled stops; one tidied off the list after it came does not', async () => {
    const first = open();
    await first.row({ status: 'uploading', id: 'm1' });
    await first.drop();
    expect(first.hear.stopped).toHaveBeenCalledTimes(1);

    const second = open();
    await second.row({ status: 'done', id: 'm1' });
    await second.drop();
    expect(second.hear.stopped).not.toHaveBeenCalled();
    await second.settled(true);
    expect(second.hear.ready).toHaveBeenCalledTimes(1);
  });

  it('that no piece could be made of stays stopped, though its bytes go on', async () => {
    const { hear, row } = open({
      draft: async () => {
        throw new Error('no connection');
      },
    });
    await row({ status: 'uploading', id: 'm1', progress: 4 });
    expect(hear.stopped).toHaveBeenLastCalledWith('It can’t be put there.');
    hear.sent.mockClear();
    await row({ progress: 60 });
    await row({ status: 'done' });
    expect(hear.sent).not.toHaveBeenCalled();
    expect(hear.settling).not.toHaveBeenCalled();
  });

  /** An answer that comes when the test says so. */
  function held<T>(name: string, calls: string[]) {
    const waiting: { yes(answer: T): void; no(error: unknown): void }[] = [];
    return {
      ask: (...args: unknown[]) => {
        calls.push(
          [name, ...args.filter((x) => typeof x === 'string')].join(' ')
        );
        return new Promise<T>((yes, no) => waiting.push({ yes, no }));
      },
      answer: async (n: number, value: T) => {
        waiting[n]?.yes(value);
        await settle();
      },
      refuse: async (n: number, error: unknown) => {
        waiting[n]?.no(error);
        await settle();
      },
    };
  }

  it.each([
    'draft',
    'close',
  ] as const)('that is cancelled before its %s has answered lands nowhere', async (step) => {
    const calls: string[] = [];
    const slow = held<string>(step, calls);
    const {
      calls: others,
      deps,
      drop,
      hear,
      row,
    } = open({
      [step]: slow.ask,
    });
    await row({ status: 'uploading', id: 'm1' });
    await drop();
    expect(hear.stopped).toHaveBeenCalledTimes(1);
    await slow.answer(0, 'c1');
    expect(hear.made).not.toHaveBeenCalled();
    expect(deps.watch).not.toHaveBeenCalled();
    expect([...others, ...calls].join()).not.toContain('publish');
    expect(hear.stopped).toHaveBeenCalledTimes(1);
  });

  it('that is cancelled while its publishing is asked for is not watched', async () => {
    const slow = held<null>('publish', []);
    const { deps, drop, row } = open({ publishWhenReady: slow.ask });
    await row({ status: 'uploading', id: 'm1' });
    await drop();
    await slow.answer(0, null);
    expect(deps.watch).not.toHaveBeenCalled();
  });

  const again = async (row: ReturnType<typeof open>['row']) => {
    await row({ status: 'error' });
    await row({ status: 'queued', id: null });
    await row({ status: 'uploading', id: 'm2' });
  };

  it('that is tried again while its draft is being made is one piece, with the newer media', async () => {
    const { calls, deps, hear, row } = open();
    const slow = held<string>('draft', calls);
    deps.draft = slow.ask;
    await row({ status: 'uploading', id: 'm1' });
    await again(row);
    await slow.answer(0, 'c1');
    await slow.answer(1, 'c2');
    expect(calls).toEqual(['draft', 'attach c1 m2', 'close c1', 'publish c1']);
    expect(hear.made).toHaveBeenCalledTimes(1);
    expect(deps.watch).toHaveBeenCalledTimes(1);
    expect(deps.watch).toHaveBeenCalledWith('m2', expect.anything());
  });

  it('that is tried again while it is being closed is one piece, with the newer media', async () => {
    const { calls, deps, hear, row } = open();
    const slow = held<null>('close', calls);
    deps.close = slow.ask;
    await row({ status: 'uploading', id: 'm1' });
    await again(row);
    await slow.answer(0, null);
    await slow.answer(1, null);
    expect(calls).toEqual(['draft', 'close c1', 'attach c1 m2', 'publish c1']);
    expect(hear.made).toHaveBeenCalledTimes(1);
    expect(deps.watch).toHaveBeenCalledTimes(1);
    expect(deps.watch).toHaveBeenCalledWith('m2', expect.anything());
  });

  it('that is tried again while its publishing is asked for is asked for again, with the newer media', async () => {
    const { calls, deps, row } = open();
    const slow = held<null>('publish', calls);
    deps.publishWhenReady = slow.ask;
    await row({ status: 'uploading', id: 'm1' });
    await again(row);
    await slow.answer(0, null);
    await slow.answer(1, null);
    expect(calls).toEqual([
      'draft',
      'close c1',
      'publish c1',
      'attach c1 m2',
      'publish c1',
    ]);
    expect(deps.watch).toHaveBeenCalledTimes(1);
    expect(deps.watch).toHaveBeenCalledWith('m2', expect.anything());
  });

  it('whose draft could not be closed is closed when it is tried again, and not made again', async () => {
    const { calls, deps, hear, row } = open();
    const slow = held<null>('close', calls);
    deps.close = slow.ask;
    await row({ status: 'uploading', id: 'm1' });
    await slow.refuse(0, { said: 'Not yours to change.' });
    expect(hear.stopped).toHaveBeenLastCalledWith('Not yours to change.');
    await again(row);
    await slow.answer(1, null);
    expect(calls).toEqual([
      'draft',
      'close c1',
      'attach c1 m2',
      'close c1',
      'publish c1',
    ]);
    expect(hear.made).toHaveBeenCalledTimes(1);
  });

  it('whose first draft failed because its media was already gone is made with the newer', async () => {
    const { calls, deps, hear, row } = open();
    const slow = held<string>('draft', calls);
    deps.draft = slow.ask;
    await row({ status: 'uploading', id: 'm1' });
    await again(row);
    const before = hear.stopped.mock.calls.length;
    await slow.refuse(0, { said: 'No such media.' });
    await slow.answer(1, 'c2');
    expect(calls).toEqual(['draft', 'draft', 'close c2', 'publish c2']);
    expect(hear.made).toHaveBeenCalledTimes(1);
    // What failed is over: nothing is said of it.
    expect(hear.stopped).toHaveBeenCalledTimes(before);
  });

  describe('that is cancelled takes its empty draft with it', () => {
    it.each([
      'draft',
      'close',
    ] as const)('when its %s had not answered yet', async (step) => {
      const { calls, deps, drop, row } = open();
      const slow = held<string>(step, calls);
      deps[step] = slow.ask;
      await row({ status: 'uploading', id: 'm1' });
      await drop();
      expect(calls.join()).not.toContain('discard');
      await slow.answer(0, 'c1');
      expect(calls.filter((c) => c.startsWith('discard'))).toEqual([
        'discard c1',
      ]);
    });

    it('when it could not be closed, and was then let go of', async () => {
      const { calls, row, drop } = open({
        close: async () => {
          throw new Error('no connection');
        },
      });
      await row({ status: 'uploading', id: 'm1' });
      expect(calls).toEqual(['draft']);
      await drop();
      expect(calls).toEqual(['draft', 'discard c1']);
    });

    it('and says nothing when that fails', async () => {
      const { calls, deps, drop, hear, row } = open({
        discard: async () => {
          throw { said: 'No.' };
        },
      });
      const slow = held<string>('draft', calls);
      deps.draft = slow.ask;
      await row({ status: 'uploading', id: 'm1' });
      await drop();
      await slow.answer(0, 'c1');
      expect(hear.stopped).toHaveBeenCalledTimes(1);
      expect(hear.stopped).toHaveBeenCalledWith();
    });

    it('but never one that reached its stage, or was asked to be published', async () => {
      const { calls, deps, drop, hear, row } = open();
      const slow = held<null>('publish', calls);
      deps.publishWhenReady = slow.ask;
      await row({ status: 'uploading', id: 'm1' });
      expect(hear.made).toHaveBeenCalledTimes(1);
      await drop();
      await slow.answer(0, null);
      expect(calls).toEqual(['draft', 'close c1', 'publish c1']);
    });

    it('but not when there is none', async () => {
      const { calls, deps, drop, row } = open();
      const slow = held<string>('draft', calls);
      deps.draft = slow.ask;
      await row({ status: 'uploading', id: 'm1' });
      await drop();
      await slow.refuse(0, new Error('no connection'));
      expect(calls).toEqual(['draft']);
    });

    it('but not one that failed by itself: Try again uses it', async () => {
      const { calls, row } = open({
        close: async () => {
          throw new Error('no connection');
        },
      });
      await row({ status: 'uploading', id: 'm1' });
      await row({ status: 'error' });
      expect(calls).toEqual(['draft']);
      await row({ status: 'queued', id: null });
      await row({ status: 'uploading', id: 'm2' });
      expect(calls).toEqual(['draft', 'attach c1 m2']);
    });
  });

  it('may be tried again, or cancelled, at any moment of being made', async () => {
    for (let turn = 0; turn < 30; turn += 1) {
      const at = async (
        then: (o: ReturnType<typeof open>) => Promise<void>
      ) => {
        const one = open();
        // The row is there, and nothing has been answered yet.
        one.start({ status: 'uploading', id: 'm1' });
        for (let i = 0; i < turn; i += 1) await Promise.resolve();
        await then(one);
        return one;
      };
      const second = await at(async ({ start, row }) => {
        start({ status: 'error' });
        start({ status: 'queued', id: null });
        await row({ status: 'uploading', id: 'm2' });
      });
      const watched = vi.mocked(second.deps.watch).mock.calls;
      expect(watched.at(-1)?.[0], `turn ${turn}`).toBe('m2');
      // Only the last one is listened to.
      expect(second.unwatch).toHaveBeenCalledTimes(watched.length - 1);
      expect(second.calls.filter((c) => c === 'draft')).toHaveLength(1);
      expect(second.calls.at(-1)).toBe('publish c1');
      expect(second.hear.made).toHaveBeenCalledTimes(1);

      const gone = await at(({ drop }) => drop());
      const listened = vi.mocked(gone.deps.watch).mock.calls.length;
      expect(gone.unwatch, `turn ${turn}`).toHaveBeenCalledTimes(listened);
      expect(gone.hear.stopped).toHaveBeenCalledTimes(1);
      // The draft is in its stage, or it is taken away again: never neither.
      const drafts = gone.calls.filter((c) => c === 'draft').length;
      const away = gone.calls.filter((c) => c.startsWith('discard')).length;
      const landed = gone.hear.made.mock.calls.length;
      expect(landed + away, `turn ${turn}`).toBe(drafts);
    }
  });

  it('that the queue does not take is not on its way', () => {
    const { hear } = open({
      queue: { items: [], add: () => [] } as never,
    });
    expect(hear.stopped).toHaveBeenCalledTimes(1);
  });
});
