import { LOOK_KEY } from '@codex/validation/pure';
import { describe, expect, it, vi } from 'vitest';

const { read, part } = vi.hoisted(() => {
  const read = { parts: [] as string[] };
  return {
    read,
    part: (name: string, module: object) => () => {
      read.parts.push(name);
      return module;
    },
  };
});
vi.mock('./drawn/sheets', part('sheets', { FONTS: 'f', SHEETS: ['s'] }));
vi.mock('./drawn/lands', part('lands', { landOf: () => 'sea' }));
vi.mock('./drawn/frame/Start.svelte', part('start', { default: 'Start' }));
vi.mock('./drawn/frame/End.svelte', part('end', { default: 'End' }));
vi.mock('./drawn/frame/ripple', part('ripple', { ripple: {} }));
vi.mock('./drawn/pages/ForYou.svelte', part('forYou', { default: 'ForYou' }));

import { drawnFrame, drawnPage } from './pages';
import { LOOK_PREVIEW } from './preview';

const org = (slug: string, look?: string) => ({
  slug,
  brandFineTune: {
    tokenOverrides: look ? JSON.stringify({ [LOOK_KEY]: look }) : null,
  },
});
const MARROW = org('of-blood-and-bones', 'drawn');
const at = (id: string) => ({ depends: vi.fn(), route: { id } });
const HOME = '/_org/[slug]/(space)';

// In order: what is not asked for is told by nothing having been read yet.
describe('what a look brings', () => {
  it('is nothing for a space without it, nor for one that may not have it', async () => {
    for (const other of [
      org('studio-alpha'),
      org('studio-alpha', 'drawn'),
      org('of-blood-and-bones', 'today'),
    ]) {
      expect(await drawnFrame(at(HOME), other)).toBeNull();
      expect(await drawnPage(at(HOME), other, 'forYou')).toBeNull();
    }
    expect(read.parts).toEqual([]);
  });

  it('is nothing in the studio of the space that has it', async () => {
    expect(await drawnFrame(at('/_org/[slug]/studio'), MARROW)).toBeNull();
    expect(
      await drawnFrame(at('/_org/[slug]/studio/content/[id]'), MARROW)
    ).toBeNull();
    expect(read.parts).toEqual([]);
  });

  it('is the frame and the page, read once, the same object at every move', async () => {
    const first = await drawnFrame(at(HOME), MARROW);
    expect(first).toMatchObject({ Start: 'Start', End: 'End', sheets: ['s'] });
    expect(await drawnFrame(at('/_org/[slug]/(space)/new'), MARROW)).toBe(
      first
    );
    expect(await drawnPage(at(HOME), MARROW, 'forYou')).toBe('ForYou');
    expect([...read.parts].sort()).toEqual(
      ['end', 'forYou', 'lands', 'ripple', 'sheets', 'start'].sort()
    );
  });

  it('is asked again when a look is tried on', async () => {
    const event = at(HOME);
    await drawnFrame(event, MARROW);
    expect(event.depends).toHaveBeenCalledWith(LOOK_PREVIEW);
  });
});
