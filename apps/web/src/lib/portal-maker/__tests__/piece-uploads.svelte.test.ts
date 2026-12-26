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
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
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
  const row = async (fact: Partial<Row>) => {
    Object.assign(queue.items[0] as Row, fact);
    flushSync();
    await settle();
  };
  return {
    deps,
    calls,
    hear,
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

  it('that the queue does not take is not on its way', () => {
    const { hear } = open({
      queue: { items: [], add: () => [] } as never,
    });
    expect(hear.stopped).toHaveBeenCalledTimes(1);
  });
});
