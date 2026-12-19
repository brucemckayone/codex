/**
 * The held page's own `holdOf` (Codex-4mxee.10.18 step 4): For you's held
 * page is read after the held page, so a press on For you is held only once
 * it is in. Before, the press is today's move (no frame, so no For you).
 */
import { describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => {
  let readIn = (): void => undefined;
  const read = new Promise<void>((resolve) => {
    readIn = resolve;
  });
  return { frames: [] as unknown[], read, readIn: () => readIn() };
});

vi.mock('$lib/piece/hold-of', () => ({
  holdOf: (
    _link: unknown,
    _here: unknown,
    _press: unknown,
    on: { frame: unknown }
  ) => {
    seen.frames.push(on.frame);
    return null;
  },
}));
vi.mock('$lib/components/for-you/ForYouHeld.svelte', async () => {
  await seen.read;
  return { default: () => undefined };
});
vi.mock('$lib/components/portal-inside/InsideHeld.svelte', () => ({
  default: () => undefined,
}));
vi.mock('$lib/components/portal-page/SalesHeld.svelte', () => ({
  default: () => undefined,
}));
vi.mock('$lib/components/piece/PieceHeld.svelte', () => ({
  default: () => undefined,
}));

describe('HeldPage holdOf', () => {
  const frame = {
    org: { id: 'o1', slug: 'of-blood-and-bones', name: 'Of Blood & Bones' },
    user: { name: 'Sam Viewer' },
    sets: null,
    setsLater: null,
  };
  const press = () => {
    const link = document.createElement('a');
    link.href = '/';
    return [
      link,
      new URL('http://of-blood-and-bones.lvh.me/watch'),
      new MouseEvent('click'),
      { place: null, wide: true, portals: [], frame, now: 0 },
    ] as const;
  };

  it('holds no For you until For you’s held page is read, then hands the frame on', async () => {
    // Read here, not at the top: a held page that waits on For you's to be
    // read (the gate below) then fails this test on time, not the file.
    const { holdOf } = await import('./HeldPage.svelte');
    holdOf(...press());
    expect(seen.frames).toEqual([null]);

    seen.readIn();
    await vi.waitFor(() => {
      holdOf(...press());
      expect(seen.frames.at(-1)).toBe(frame);
    });
  });
});
