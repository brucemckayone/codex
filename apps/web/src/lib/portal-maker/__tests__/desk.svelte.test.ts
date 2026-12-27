import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createDesk,
  type Desk,
  type KeptDraft,
  keepInBrowser,
  type SendResult,
} from '../desk.svelte';

interface Doc {
  title: string;
  stages: { name: string }[];
}
const DOC: Doc = { title: 'Quiet water', stages: [{ name: 'Arrive' }] };
const WAIT = 1000;

function setUp(
  o: {
    kept?: KeptDraft<Doc> | null;
    aside?: Doc | null;
    answers?: SendResult[];
    rev?: number;
    read?: () => Promise<KeptDraft<Doc> | null>;
  } = {}
) {
  let kept = o.kept ?? null;
  let aside = o.aside ?? null;
  const answers = [...(o.answers ?? [])];
  let rev = o.rev ?? 4;
  const sent: { rev: number; doc: Doc }[] = [];
  const send = vi.fn(async (r: number, doc: Doc): Promise<SendResult> => {
    sent.push({ rev: r, doc });
    return answers.shift() ?? { ok: true, rev: ++rev };
  });
  const desk = createDesk<Doc>({
    doc: structuredClone(DOC),
    rev,
    send,
    read: o.read,
    keep: {
      read: () => kept,
      write: (k) => {
        kept = structuredClone(k);
      },
      clear: () => {
        kept = null;
      },
      readAside: () => aside,
      setAside: (doc) => {
        aside = doc && structuredClone(doc);
      },
    },
  });
  open.push(desk);
  return { desk, send, sent, kept: () => kept, aside: () => aside };
}
const open: Desk<Doc>[] = [];
const type = (desk: Desk<Doc>, words: string) => {
  for (let i = 1; i <= words.length; i += 1) {
    desk.edit((d) => {
      d.title = words.slice(0, i);
    }, 'title');
  }
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  for (const desk of open.splice(0)) desk.dispose();
  vi.useRealTimers();
});

describe('saving', () => {
  it('saves the whole draft once, a second after typing stops', async () => {
    const { desk, sent } = setUp();
    type(desk, 'Still');
    await vi.advanceTimersByTimeAsync(WAIT - 1);
    expect(sent).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(sent).toEqual([
      { rev: 4, doc: { title: 'Still', stages: [{ name: 'Arrive' }] } },
    ]);
    expect(desk.rev).toBe(5);
    expect(desk.saving.status).toBe('saved');
  });

  it('saves nothing when nothing changed', async () => {
    const { desk, send } = setUp();
    await expect(desk.flush()).resolves.toEqual({ ok: true });
    await vi.advanceTimersByTimeAsync(WAIT * 3);
    expect(send).not.toHaveBeenCalled();
  });

  it('sends what was typed while a save was on its way, against the new revision', async () => {
    const { desk, send, sent, kept } = setUp();
    let answer: (r: SendResult) => void = () => {};
    send.mockImplementationOnce((rev, doc) => {
      sent.push({ rev, doc });
      return new Promise<SendResult>((done) => {
        answer = done;
      });
    });
    type(desk, 'One');
    await vi.advanceTimersByTimeAsync(WAIT);
    type(desk, 'One more');
    answer({ ok: true, rev: 9 });
    await vi.advanceTimersByTimeAsync(0);
    expect(sent.map((s) => [s.rev, s.doc.title])).toEqual([
      [4, 'One'],
      [9, 'One more'],
    ]);
    expect(kept()).toBeNull();
  });

  it('still holds those late letters here when the save after it fails', async () => {
    const { desk, send, kept } = setUp({
      answers: [{ ok: false, message: 'No connection' }],
    });
    let answer: (r: SendResult) => void = () => {};
    send.mockImplementationOnce(
      () =>
        new Promise<SendResult>((done) => {
          answer = done;
        })
    );
    type(desk, 'One');
    await vi.advanceTimersByTimeAsync(WAIT);
    type(desk, 'One more');
    answer({ ok: true, rev: 9 });
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledTimes(2);
    expect(kept()).toMatchObject({ rev: 9, doc: { title: 'One more' } });
  });

  it('keeps the words here when a save fails, and sends them on the next try', async () => {
    const { desk, sent, kept } = setUp({
      answers: [{ ok: false, message: 'No connection' }],
    });
    type(desk, 'Kept');
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(desk.saving.status).toBe('error');
    expect(kept()).toMatchObject({ rev: 4, doc: { title: 'Kept' } });
    desk.saving.retry();
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toHaveLength(2);
    expect(kept()).toBeNull();
  });
});

describe('a server that cannot be reached', () => {
  it('is no answer: the words stay here, and nothing of the browser’s is said', async () => {
    const { desk, send, kept } = setUp();
    send.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    type(desk, 'Still');
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(desk.saving.status).toBe('error');
    expect(desk.saving.errorMessage).toBe('');
    expect(kept()?.doc.title).toBe('Still');
    expect(desk.unsent).toBe(true);
  });
});

describe('a save that arrived, and whose answer never came', () => {
  const LOST = { ok: false as const, message: '' };
  const stale = (over: object = {}) => ({
    ok: false as const,
    stale: { rev: 5, did: 'saved' as const, by: 'Me', at: '', ...over },
  });
  const there = (title: string, rev = 5) =>
    vi.fn(async () => ({
      rev,
      // As the database gives it back: in another order.
      doc: { stages: DOC.stages, title } as Doc,
    }));
  /** One is lost, more is written, and the next is refused. */
  async function goOn(o: Parameters<typeof setUp>[0]) {
    const all = setUp({ answers: [LOST, stale()], ...o });
    type(all.desk, 'Salt');
    await vi.advanceTimersByTimeAsync(WAIT);
    all.desk.edit((d) => {
      d.title = 'Salt water';
    });
    await vi.advanceTimersByTimeAsync(WAIT);
    return all;
  }

  it('is taken for what it is: nobody is asked, and what came after goes on', async () => {
    const read = there('Salt');
    const { desk, sent, kept } = await goOn({
      read,
      answers: [LOST, stale(), { ok: true, rev: 6 }],
    });
    expect(read).toHaveBeenCalledTimes(1);
    expect(sent.map(({ rev, doc }) => [rev, doc.title])).toEqual([
      [4, 'Salt'],
      [4, 'Salt water'],
      [5, 'Salt water'],
    ]);
    expect([desk.stale, desk.rev, desk.unsent]).toEqual([null, 6, false]);
    expect(desk.leftBehind).toBeNull();
    expect(kept()).toBeNull();
  });

  it('is so for the same words sent again, with nothing more to send', async () => {
    const { desk, sent } = setUp({
      answers: [LOST, stale()],
      read: there('Salt'),
    });
    type(desk, 'Salt');
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(await desk.flush()).toMatchObject({ ok: true });
    expect(sent).toHaveLength(2);
    expect([desk.stale, desk.rev, desk.unsent]).toEqual([null, 5, false]);
  });

  it.each<[string, Parameters<typeof setUp>[0]]>([
    ['other words', { read: there('Bone') }],
    ['yet another save', { read: there('Salt', 7) }],
    ['nothing any more', { read: async () => null }],
    [
      'a publish',
      { read: there('Salt'), answers: [LOST, stale({ did: 'published' })] },
    ],
  ])('is somebody else’s when the server has %s', async (_, o) => {
    const { desk, sent } = await goOn(o);
    expect(desk.stale?.rev).toBe(5);
    expect(sent).toHaveLength(2);
    expect(desk.doc.title).toBe('Salt water');
  });

  it('is somebody else’s where every save was answered: nothing is read', async () => {
    const read = there('Salt');
    const { desk } = setUp({ answers: [stale()], read });
    type(desk, 'Salt');
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(desk.stale?.rev).toBe(5);
    expect(read).not.toHaveBeenCalled();
  });

  it('is asked again when that could not be read either', async () => {
    const read = there('Salt').mockRejectedValueOnce(new TypeError('no line'));
    const { desk } = await goOn({
      read,
      answers: [LOST, stale(), stale(), { ok: true, rev: 6 }],
    });
    expect([desk.stale, desk.unsent]).toEqual([null, true]);
    expect(desk.saving.status).toBe('error');
    await desk.flush();
    expect([desk.stale, desk.rev, desk.unsent]).toEqual([null, 6, false]);
  });

  it('is nothing left behind when its creator comes back', () => {
    const old = setUp({
      rev: 5,
      kept: { rev: 4, doc: { stages: DOC.stages, title: DOC.title } },
    });
    expect(old.desk.leftBehind).toBeNull();
    expect(old.kept()).toBeNull();
  });
});

describe('something done with what the server has', () => {
  it('is after what waited, and with nothing sent beside it', async () => {
    const { desk, sent, kept } = setUp();
    type(desk, 'Still');
    let finish: (answer: { rev: number }) => void = () => {};
    const seen: unknown[] = [];
    const done = desk.alone((rev) => {
      seen.push([rev, sent.map(({ doc }) => doc.title)]);
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual([[5, ['Still']]]);
    // They go on typing while it is at work.
    type(desk, 'Still water');
    await vi.advanceTimersByTimeAsync(WAIT * 5);
    expect(sent).toHaveLength(1);
    expect((await desk.flush()).ok).toBe(false);
    finish({ rev: 9 });
    expect(await done).toBe(true);
    expect(kept()).toMatchObject({ rev: 9, doc: { title: 'Still water' } });
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(sent.at(-1)).toMatchObject({
      rev: 9,
      doc: { title: 'Still water' },
    });
  });

  it('is not done when what waited could not be sent', async () => {
    const { desk, kept } = setUp({ answers: [{ ok: false }] });
    type(desk, 'Still');
    const work = vi.fn();
    expect(await desk.alone(work)).toBe(false);
    expect(work).not.toHaveBeenCalled();
    expect(kept()?.doc.title).toBe('Still');
  });

  it('sends nothing on when nobody knows what became of it, until it is tried again', async () => {
    const { desk, sent, kept } = setUp();
    const lost = desk.alone(() => Promise.reject(new TypeError('gone')));
    await expect(lost).rejects.toThrow('gone');
    type(desk, 'Still');
    await vi.advanceTimersByTimeAsync(WAIT * 5);
    expect(sent).toHaveLength(0);
    expect(kept()?.doc.title).toBe('Still');
    // The same revision: it is the same thing once more, not another.
    const revs: number[] = [];
    await desk.alone(async (rev) => {
      revs.push(rev);
      return { rev: 5 };
    });
    expect(revs).toEqual([4]);
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(sent).toMatchObject([{ rev: 5, doc: { title: 'Still' } }]);
  });

  it('that is refused as somebody else’s says so, and keeps every letter here', async () => {
    const { desk, sent, kept } = setUp();
    const stale = {
      rev: 8,
      did: 'saved' as const,
      by: 'Ana',
      at: '2026-12-27T03:00:00Z',
    };
    await desk.alone(async () => ({ stale }));
    expect(desk.stale).toEqual(stale);
    type(desk, 'Still');
    await vi.advanceTimersByTimeAsync(WAIT * 2);
    expect(sent).toHaveLength(0);
    expect(kept()?.doc.title).toBe('Still');
    expect(await desk.alone(async () => null)).toBe(false);
  });

  it('that leaves the revision as it was goes on as before', async () => {
    const { desk, sent } = setUp();
    expect(await desk.alone(async () => null)).toBe(true);
    type(desk, 'Still');
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(sent).toMatchObject([{ rev: 4 }]);
  });
});

describe('undo', () => {
  it('takes back a sentence, not a letter, and puts it back', () => {
    const { desk } = setUp();
    type(desk, 'Still water');
    desk.undo();
    expect(desk.doc.title).toBe('Quiet water');
    expect(desk.canUndo).toBe(false);
    desk.redo();
    expect(desk.doc.title).toBe('Still water');
  });

  it('starts a new step after a pause, and in another box', async () => {
    const { desk } = setUp();
    type(desk, 'One');
    await vi.advanceTimersByTimeAsync(2000);
    type(desk, 'One two');
    desk.edit((d) => {
      d.stages[0].name = 'Begin';
    }, 'stage');
    desk.undo();
    expect([desk.doc.title, desk.doc.stages[0].name]).toEqual([
      'One two',
      'Arrive',
    ]);
    desk.undo();
    expect(desk.doc.title).toBe('One');
  });

  it('never takes back a change somebody made elsewhere in the draft', () => {
    const { desk } = setUp();
    desk.edit((d) => d.stages.push({ name: 'Go under' }));
    type(desk, 'Renamed');
    desk.undo();
    expect(desk.doc.stages).toHaveLength(2);
    expect(desk.doc.title).toBe('Quiet water');
  });

  it('is saved like any other change', async () => {
    const { desk, sent } = setUp();
    type(desk, 'New');
    await vi.advanceTimersByTimeAsync(WAIT);
    desk.undo();
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(sent.at(-1)?.doc.title).toBe('Quiet water');
  });

  it('forgets what could be redone once something new is written', () => {
    const { desk } = setUp();
    type(desk, 'A');
    desk.undo();
    type(desk, 'B');
    expect(desk.canRedo).toBe(false);
  });
});

describe('changed somewhere else', () => {
  const stale = {
    rev: 12,
    did: 'saved' as const,
    by: 'Bruce',
    at: '2026-12-26T14:00:00Z',
  };

  it('says so, stops sending, and still keeps every letter here', async () => {
    const { desk, send, kept } = setUp({ answers: [{ ok: false, stale }] });
    type(desk, 'Mine');
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(desk.stale).toEqual(stale);
    type(desk, 'Mine still');
    await vi.advanceTimersByTimeAsync(WAIT * 3);
    expect(send).toHaveBeenCalledTimes(1);
    expect(kept()?.doc.title).toBe('Mine still');
    await expect(desk.flush()).resolves.toMatchObject({ ok: false });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('takes theirs, and puts mine aside', async () => {
    const { desk, send, kept, aside } = setUp({
      answers: [{ ok: false, stale }],
    });
    type(desk, 'Mine');
    await vi.advanceTimersByTimeAsync(WAIT);
    desk.takeTheirs({ rev: 12, doc: { title: 'Theirs', stages: [] } });
    expect([desk.doc.title, desk.rev, desk.stale, desk.canUndo]).toEqual([
      'Theirs',
      12,
      null,
      false,
    ]);
    expect(kept()).toBeNull();
    expect(aside()?.title).toBe('Mine');
    expect(desk.leftBehind?.title).toBe('Mine');
    // The save that was refused stays "failed", and nothing waits to be sent.
    expect([desk.saving.status, desk.unsent]).toEqual(['error', false]);
    await vi.advanceTimersByTimeAsync(WAIT * 2);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('keeps mine, and sends it over theirs', async () => {
    const { desk, sent } = setUp({ answers: [{ ok: false, stale }] });
    type(desk, 'Mine');
    await vi.advanceTimersByTimeAsync(WAIT);
    desk.keepMine();
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(sent.at(-1)).toMatchObject({ rev: 12, doc: { title: 'Mine' } });
    expect(desk.stale).toBeNull();
  });
});

describe('coming back', () => {
  it('brings back what the server never got, and sends it', async () => {
    const { desk, sent } = setUp({
      kept: { rev: 4, doc: { title: 'Unsent', stages: [] } },
    });
    expect(desk.recovered).toBe(true);
    expect(desk.doc.title).toBe('Unsent');
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(sent.at(-1)?.doc.title).toBe('Unsent');
  });

  it('never mixes an older unsent copy into a newer draft', async () => {
    const { desk, send } = setUp({
      kept: { rev: 3, doc: { title: 'Old', stages: [] } },
    });
    expect(desk.recovered).toBe(false);
    expect(desk.doc.title).toBe('Quiet water');
    expect(desk.leftBehind).toMatchObject({ title: 'Old' });
    await vi.advanceTimersByTimeAsync(WAIT * 2);
    expect(send).not.toHaveBeenCalled();
  });

  it('keeps that older copy through new writing, a save and another visit', async () => {
    const { desk, aside } = setUp({
      kept: { rev: 3, doc: { title: 'Old', stages: [] } },
    });
    type(desk, 'New words');
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(aside()?.title).toBe('Old');
    const again = setUp({ aside: aside() });
    expect(again.desk.leftBehind?.title).toBe('Old');
    expect(again.desk.recovered).toBe(false);
    again.desk.letGo();
    expect([again.desk.leftBehind, again.aside()]).toEqual([null, null]);
  });
});

describe('keepInBrowser', () => {
  afterEach(() => localStorage.clear());

  it('keeps one portal apart from another', () => {
    const a = keepInBrowser<Doc>('a');
    a.write({ rev: 1, doc: DOC });
    expect(a.read()).toEqual({ rev: 1, doc: DOC });
    expect(keepInBrowser<Doc>('b').read()).toBeNull();
    a.setAside({ title: 'Older', stages: [] });
    a.clear();
    expect(a.read()).toBeNull();
    expect(a.readAside()).toEqual({ title: 'Older', stages: [] });
    a.setAside(null);
    expect(a.readAside()).toBeNull();
  });

  it('reads something broken as nothing', () => {
    localStorage.setItem('portal-draft:a', '{half');
    expect(keepInBrowser('a').read()).toBeNull();
    localStorage.setItem('portal-draft:a', '{"doc":{}}');
    expect(keepInBrowser('a').read()).toBeNull();
  });
});
