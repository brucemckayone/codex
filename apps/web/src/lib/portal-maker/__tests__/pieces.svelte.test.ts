/**
 * What the maker knows of a portal's pieces, and a file on its way into a
 * stage: it is in the document from the moment the server has a piece for it,
 * and nothing says it can be opened before it can.
 */
import type { PortalDoc, PortalPiece } from '@codex/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { blankPortal } from '../blank';
import { createDesk } from '../desk.svelte';
import { freshStage, takeStageOut } from '../path';
import { createPieces, namedOf, type UploadHearing } from '../pieces.svelte';

const piece = (over: Partial<PortalPiece> = {}): PortalPiece => ({
  id: 'p1',
  title: 'Keeping watch',
  kind: 'video',
  minutes: null,
  picture: null,
  published: false,
  free: false,
  portalsOnly: false,
  inPortals: [],
  ...over,
});

function open(publishPiece = vi.fn(async () => ({ ok: true }) as never)) {
  const desk = createDesk<PortalDoc>({
    doc: { ...blankPortal('Ash'), stages: [{ ...freshStage('A'), id: '1' }] },
    rev: 1,
    send: async (rev) => ({ ok: true, rev: rev + 1 }),
  });
  let hear!: UploadHearing;
  const pieces = createPieces({
    desk,
    known: { a: { ...namedOf(piece()), title: 'Ash' } },
    server: {
      findPieces: vi.fn(),
      publishPiece,
      uploadPiece: (_file, _title, h) => {
        hear = h;
      },
    },
  });
  return { desk, pieces, publishPiece, hear: () => hear };
}
const film = () =>
  new File(['x'], 'keeping_watch-2.mp4', { type: 'video/mp4' });

describe('a piece', () => {
  it('leaves the library only if it is in it: free, and published', () => {
    const leaves = (over: Partial<PortalPiece>) =>
      namedOf(piece(over)).leavesLibrary;
    expect(leaves({ free: true, published: true })).toBe(true);
    expect(leaves({ free: true })).toBe(false);
    expect(leaves({ published: true })).toBe(false);
  });

  it('is not made older by what the chooser found before', async () => {
    const { pieces } = open();
    await pieces.publish('a');
    pieces.meet(piece({ id: 'a', published: false }));
    pieces.meet(piece({ id: 'n', title: 'New' }));
    expect(pieces.named.a?.published).toBe(true);
    expect(pieces.named.n?.title).toBe('New');
  });

  it('is published once, however often it is pressed', async () => {
    const { pieces, publishPiece } = open();
    const first = pieces.publish('a');
    expect(pieces.isPublishing('a')).toBe(true);
    expect(await pieces.publish('a')).toBe(false);
    expect(await first).toBe(true);
    expect(publishPiece).toHaveBeenCalledTimes(1);
    expect(pieces.named.a).toMatchObject({
      published: true,
      leavesLibrary: false,
      portalsOnly: false,
    });
    expect(pieces.isPublishing('a')).toBe(false);
  });

  it.each([
    [
      async () => ({ ok: false, message: 'Set up payouts first.' }),
      'Set up payouts first.',
    ],
    [async () => ({ ok: false }), null],
    [
      async () => {
        throw new Error('no connection');
      },
      null,
    ],
  ])('that was refused is not called published', async (answer, reason) => {
    const { pieces } = open(vi.fn(answer as never));
    expect(await pieces.publish('a')).toBe(false);
    expect(pieces.named.a?.published).toBe(false);
    expect(pieces.troubleOf('a')).toBe(reason);
    expect(pieces.troubleOf('b')).toBeUndefined();
  });

  it('that was refused can be tried again, and the reason goes', async () => {
    const answers = [{ ok: false, message: 'No.' }, { ok: true }];
    const { pieces } = open(vi.fn(async () => answers.shift() as never));
    await pieces.publish('a');
    const again = pieces.publish('a');
    expect(pieces.troubleOf('a')).toBeUndefined();
    expect(await again).toBe(true);
  });
});

describe('a file on its way', () => {
  it('waits in its stage, joins the document when it is a piece, and is ready last', () => {
    const { desk, pieces, hear } = open();
    const ready = vi.fn();
    pieces.upload(film(), '1', ready);
    expect(pieces.waitingIn('1')).toMatchObject([
      { title: 'keeping watch 2', kind: 'video', step: 'sending', percent: 0 },
    ]);
    expect(pieces.waitingIn('2')).toEqual([]);
    expect(desk.doc.stages[0]?.practices).toEqual([]);

    hear().sent(12.4);
    hear().made(piece());
    expect(desk.doc.stages[0]?.practices).toEqual([
      { content: 'p1', tryIt: false },
    ]);
    expect(pieces.waitingIn('1')).toEqual([]);
    expect(pieces.comingOf('p1')).toMatchObject({ percent: 12 });
    expect(pieces.named.p1?.published).toBe(false);

    hear().settling();
    expect(pieces.comingOf('p1')?.step).toBe('settling');
    expect(pieces.named.p1?.published).toBe(false);
    expect(ready).not.toHaveBeenCalled();

    hear().ready({
      minutes: 11,
      picture: 'http://cdn/p1.webp',
      published: true,
    });
    expect(pieces.comingOf('p1')).toBeUndefined();
    expect(pieces.named.p1).toMatchObject({ published: true, minutes: 11 });
    expect(ready).toHaveBeenCalledWith('keeping watch 2');
  });

  it('that stopped says so, and is not called ready', () => {
    const { pieces, hear } = open();
    const key = pieces.upload(film(), '1');
    hear().stopped('This file is too large.');
    expect(pieces.waitingIn('1')).toMatchObject([
      { step: 'stopped', message: 'This file is too large.' },
    ]);
    pieces.letGo(key);
    expect(pieces.waitingIn('1')).toEqual([]);
  });

  it('that was let go of before the server had its piece lands nowhere', () => {
    const { desk, pieces, hear } = open();
    const key = pieces.upload(film(), '1');
    hear().stopped();
    pieces.letGo(key);
    hear().made(piece());
    expect(desk.doc.stages[0]?.practices).toEqual([]);
    expect(desk.canUndo).toBe(false);
  });

  it('that was tried again is on its way again', () => {
    const { pieces, hear } = open();
    pieces.upload(film(), '1');
    hear().stopped();
    hear().sent(3);
    expect(pieces.waitingIn('1')).toMatchObject([
      { step: 'sending', percent: 3 },
    ]);
  });

  it('that plays, and may not be published yet, is not called published', () => {
    const { pieces, hear } = open();
    pieces.upload(film(), '1');
    hear().made(piece());
    hear().ready({ minutes: 11, picture: null, published: false });
    expect(pieces.named.p1).toMatchObject({ published: false, minutes: 11 });
  });

  it('whose stage was taken out goes to their content, not to another stage', () => {
    const { desk, pieces, hear } = open();
    desk.edit((doc) => {
      doc.stages.push({ ...freshStage('B'), id: '2' });
    });
    pieces.upload(film(), '1');
    desk.edit((doc) => takeStageOut(doc, '1'));
    hear().made(piece());
    expect(desk.doc.stages.map((s) => s.practices.length)).toEqual([0]);
    expect(pieces.comingOf('p1')).toBeUndefined();
    // What comes after it was let go of changes nothing, and breaks nothing.
    hear().sent(50);
    hear().ready({ minutes: 3, picture: null, published: true });
  });
});
