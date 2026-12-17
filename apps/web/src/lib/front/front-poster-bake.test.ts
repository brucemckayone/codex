/**
 * The poster bake's protocol and the org it draws (Codex-4mxee.12.3): the
 * studio sizes the hidden frame to each shape's viewport before it asks for
 * that shape, takes only its own frame's messages, gathers the three files,
 * stops at once when the frame says its poster is current, and gives up on a
 * frame that never answers. The bake draws the org's saved Front in World
 * with the world behind the words.
 */
import { readFront } from '@codex/validation';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrganizationData } from '$lib/types';
import {
  BAKE_VIEWPORTS,
  type BakeFrame,
  type BakeMessage,
  bakeOrg,
  isBakeMessage,
  POSTER_BAKE_TYPE,
  runPosterBake,
} from './front-poster-bake';

const COLOURS = '0123456789abcdef';
const blob = (name: string) => new Blob([name], { type: 'image/webp' });

/** A frame double: it answers each ask with that shape's files, unless told otherwise. */
function fakeFrame(answer: (m: BakeMessage) => BakeMessage | null) {
  const marker = {};
  const sizes: { width: number; height: number }[] = [];
  const asked: BakeMessage[] = [];
  const from = (data: BakeMessage, source: unknown = marker) =>
    window.dispatchEvent(
      Object.assign(new MessageEvent('message', { data }), {
        fromFrame: source,
      })
    );
  const frame: BakeFrame = {
    post: (m) => {
      asked.push(m);
      const reply = answer(m);
      if (reply) queueMicrotask(() => from(reply));
    },
    resize: (size) => sizes.push(size),
    isFrom: (event) =>
      (event as MessageEvent & { fromFrame?: unknown }).fromFrame === marker,
  };
  return { frame, sizes, asked, from };
}

const baked = (m: BakeMessage): BakeMessage | null =>
  m.kind === 'ask'
    ? {
        type: POSTER_BAKE_TYPE,
        kind: 'baked',
        shape: m.shape,
        files:
          m.shape === 'wide'
            ? { wide: blob('wide'), share: blob('share') }
            : { tall: blob('tall') },
      }
    : null;

const ready = (current = false): BakeMessage => ({
  type: POSTER_BAKE_TYPE,
  kind: 'ready',
  colours: COLOURS,
  current,
});

afterEach(() => {
  vi.useRealTimers();
});

describe('runPosterBake', () => {
  it('sizes the frame to each viewport before asking for its shape, and gathers the three files', async () => {
    const { frame, sizes, asked, from } = fakeFrame(baked);
    const run = runPosterBake(frame);
    from(ready());

    const outcome = await run;

    expect(sizes).toEqual([BAKE_VIEWPORTS.wide, BAKE_VIEWPORTS.tall]);
    expect(asked.map((m) => (m.kind === 'ask' ? m.shape : m.kind))).toEqual([
      'wide',
      'tall',
    ]);
    expect(outcome.kind).toBe('baked');
    if (outcome.kind !== 'baked') return;
    expect(outcome.colours).toBe(COLOURS);
    expect(Object.keys(outcome.files).sort()).toEqual([
      'share',
      'tall',
      'wide',
    ]);
  });

  it('draws nothing when the frame says its poster is already current', async () => {
    const { frame, asked, from } = fakeFrame(baked);
    const run = runPosterBake(frame);
    from(ready(true));

    await expect(run).resolves.toEqual({ kind: 'current' });
    expect(asked).toEqual([]);
  });

  it("takes no other window's messages", async () => {
    vi.useFakeTimers();
    const { frame, asked, from } = fakeFrame(baked);
    const run = runPosterBake(frame, { timeoutMs: 1000 });
    from(ready(), 'another-frame');
    await vi.advanceTimersByTimeAsync(1000);

    await expect(run).resolves.toEqual({ kind: 'failed' });
    expect(asked).toEqual([]);
  });

  it('fails when a shape cannot be drawn, and when the frame never answers', async () => {
    const { frame, from } = fakeFrame((m) =>
      m.kind === 'ask'
        ? { type: POSTER_BAKE_TYPE, kind: 'failed', shape: m.shape }
        : null
    );
    const run = runPosterBake(frame);
    from(ready());
    await expect(run).resolves.toEqual({ kind: 'failed' });

    vi.useFakeTimers();
    const silent = runPosterBake(fakeFrame(() => null).frame, {
      timeoutMs: 500,
    });
    await vi.advanceTimersByTimeAsync(500);
    await expect(silent).resolves.toEqual({ kind: 'failed' });
  });
});

describe('isBakeMessage', () => {
  it('takes only this protocol, field by field', () => {
    expect(isBakeMessage(ready())).toBe(true);
    expect(
      isBakeMessage({ type: POSTER_BAKE_TYPE, kind: 'ask', shape: 'wide' })
    ).toBe(true);
    expect(
      isBakeMessage({ type: POSTER_BAKE_TYPE, kind: 'ask', shape: 'square' })
    ).toBe(false);
    expect(
      isBakeMessage({ type: POSTER_BAKE_TYPE, kind: 'ready', colours: 1 })
    ).toBe(false);
    expect(
      isBakeMessage({ type: 'codex:brand-preview:v1', kind: 'ready' })
    ).toBe(false);
    expect(isBakeMessage(null)).toBe(false);
  });
});

describe('bakeOrg', () => {
  const org = (front: unknown) =>
    ({
      id: 'org-1',
      front: JSON.stringify(front),
    }) as unknown as OrganizationData;

  it('draws the World look with the world behind the words', () => {
    const front = readFront(
      bakeOrg(org({ look: 'stage', layouts: { top: 'low', media: 'picture' } }))
        .front
    );

    expect(front.look).toBe('world');
    expect(front.layouts?.media).toBe('world');
    expect(front.layouts?.top).toBe('centre');
  });

  it("keeps a World org's own centred or low first screen, and its poster", () => {
    const front = readFront(
      bakeOrg(
        org({
          look: 'world',
          layouts: { top: 'low' },
          poster: { colours: COLOURS },
          say: 'The body is the portal.',
        })
      ).front
    );

    expect(front.layouts?.top).toBe('low');
    expect(front.poster).toEqual({ colours: COLOURS });
    expect(front.say).toBe('The body is the portal.');
  });

  it('turns a side layout, which frames a picture, to the centred one', () => {
    const front = readFront(
      bakeOrg(org({ look: 'world', layouts: { top: 'side' } })).front
    );
    expect(front.layouts?.top).toBe('centre');
  });
});
