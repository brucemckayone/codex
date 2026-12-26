import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOOK_KEY } from '@codex/validation/pure';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
vi.mock('$app/environment', () => ({ browser: false, dev: true }));
vi.mock('./drawn/fonts', part('fonts', { FONTS: 'f' }));
vi.mock('./drawn/sheets', part('sheets', { FONTS: 'f', SHEETS: ['s'] }));
vi.mock(
  './drawn/lands',
  part('lands', { groundOf: () => undefined, landOf: () => 'sea' })
);
vi.mock('./drawn/frame/Start.svelte', part('start', { default: 'Start' }));
vi.mock('./drawn/frame/End.svelte', part('end', { default: 'End' }));
vi.mock('./drawn/frame/ripple', part('ripple', { ripple: {} }));
vi.mock('./drawn/player/small', part('player', { Player: 'Player' }));
vi.mock(
  './drawn/visit',
  part('visit', { visit: async () => ({ fonts: 'f', Start: 'Bar' }) })
);

let lookHere: typeof import('./frame').lookHere;
beforeEach(async () => {
  vi.resetModules();
  read.parts = [];
  ({ lookHere } = await import('./frame'));
});

const org = (slug: string, look?: string) => ({
  slug,
  brandFineTune: {
    tokenOverrides: look ? JSON.stringify({ [LOOK_KEY]: look }) : null,
  },
});
const MARROW = org('of-blood-and-bones', 'drawn');
const OTHERS = [
  org('studio-alpha'),
  org('studio-alpha', 'drawn'),
  org('of-blood-and-bones', 'today'),
];
const HOME = '/_org/[slug]/(space)';
const SALES = '/_org/[slug]/(space)/journeys/[journeySlug]';
const PIECE = '/_org/[slug]/(space)/content/[contentSlug]';
/** The same sales page, as the portal maker shows it beside its creator. */
const PREVIEW = '/_org/[slug]/(space)/brand-preview/portal';
const at = (id: string) => ({ depends: vi.fn(), route: { id } });

describe('the frame', () => {
  it('is nothing for a space without the look, nor for one that may not have it', async () => {
    for (const other of OTHERS) {
      expect(await lookHere(at(HOME), other, true)).toBeNull();
      expect(await lookHere(at(SALES), other, false)).toBeNull();
      expect(await lookHere(at(PREVIEW), other, true)).toBeNull();
    }
    expect(read.parts).toEqual([]);
  });

  it('is nothing in the studio, nor in its previews of today’s public pages', async () => {
    for (const id of [
      '/_org/[slug]/studio',
      '/_org/[slug]/studio/content/[id]',
      '/_org/[slug]/(space)/brand-preview/front',
    ]) {
      expect(await lookHere(at(id), MARROW, true)).toBeNull();
    }
    expect(read.parts).toEqual([]);
  });

  it('is whole for somebody inside, read once, the same object at every move', async () => {
    const first = await lookHere(at(HOME), MARROW, true);
    expect(first).toMatchObject({
      Start: 'Start',
      End: 'End',
      Player: 'Player',
      sheets: ['s'],
    });
    expect(await lookHere(at('/_org/[slug]/(space)/new'), MARROW, true)).toBe(
      first
    );
    expect([...read.parts].sort()).toEqual(
      ['end', 'lands', 'player', 'ripple', 'sheets', 'start'].sort()
    );
  });

  it('is a bar, a Menu and a foot for a visitor on a page drawn for them, and none of the inside', async () => {
    const look = await lookHere(at(PIECE), MARROW, false);
    expect(look).toMatchObject({ Start: 'Bar' });
    expect(await lookHere(at(PIECE), MARROW, false)).toBe(look);
    const explore = at('/_org/[slug]/(space)/explore');
    expect(await lookHere(explore, MARROW, false)).toBe(look);
    const people = at('/_org/[slug]/(space)/creators');
    expect(await lookHere(people, MARROW, false)).toBe(look);
    // The front page: at the same address somebody inside has For you.
    expect(await lookHere(at(HOME), MARROW, false)).toBe(look);
    expect(read.parts).toEqual(['visit']);
  });

  it('is the same from the last step into a portal to the page after paying: whoever buys for the first time is still a visitor there', async () => {
    const look = await lookHere(at(PIECE), MARROW, false);
    for (const paying of [
      `${SALES}/checkout`,
      `${SALES}/checkout/success`,
      `${HOME}/checkout/success`,
      `${HOME}/subscription/success`,
      `${HOME}/pricing`,
    ]) {
      expect(await lookHere(at(paying), MARROW, false), paying).toBe(look);
    }
  });

  it('is the same where there is nothing at an address', async () => {
    const lost = at(`${HOME}/[...lost=address]`);
    expect(await lookHere(lost, MARROW, false)).toMatchObject({ Start: 'Bar' });
  });

  it('is the typeface alone on one that is the whole window by itself', async () => {
    const look = await lookHere(at(SALES), MARROW, false);
    expect(look).toEqual({ fonts: 'f' });
    expect(read.parts).toEqual(['fonts']);
  });

  it('is the same in the portal maker’s preview of that page, for a member and a visitor alike', async () => {
    for (const isInside of [true, false]) {
      expect(await lookHere(at(PREVIEW), MARROW, isInside)).toEqual({
        fonts: 'f',
      });
    }
    // Its whole name: nothing under it, or beside it, comes along.
    for (const id of [`${PREVIEW}/more`, `${HOME}/brand-preview/front`]) {
      expect(await lookHere(at(id), MARROW, true), id).toBeNull();
    }
  });

  it('leaves a visitor today’s page and the org’s brand everywhere else', async () => {
    const id = '/_org/[slug]/(space)/library';
    expect(await lookHere(at(id), MARROW, false)).toBeNull();
    expect(read.parts).toEqual([]);
  });

  it('is asked again when a look is tried on', async () => {
    const event = at(HOME);
    await lookHere(event, MARROW, true);
    const { LOOK_PREVIEW } = await import('./preview');
    expect(event.depends).toHaveBeenCalledWith(LOOK_PREVIEW);
  });
});

it('is asked for by the org layout alone', () => {
  // A second way in, and Rollup takes what the frame shares with today's
  // layout out into files of their own, on every page of every space. A type
  // is no way in: nothing of it is left once it is built.
  const src = join(import.meta.dirname, '..', '..');
  const asks = readdirSync(src, { recursive: true })
    .map(String)
    .filter((file) => /\.(ts|svelte)$/.test(file) && !/\.test\.ts$/.test(file))
    .filter((file) => /^(lib|routes)/.test(file))
    .filter((file) =>
      /from '[^']*look\/frame'|from '\.\/frame'/.test(
        readFileSync(join(src, file), 'utf8').replace(/import type [^;]*;/g, '')
      )
    );
  expect(asks).toEqual([join('routes', '_org', '[slug]', '+layout.ts')]);
});
