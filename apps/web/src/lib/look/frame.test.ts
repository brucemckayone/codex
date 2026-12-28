import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOOK_KEY } from '@codex/validation/pure';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
  part('visit', {
    visit: (
      (look) => async () =>
        look
    )({ fonts: 'f', Start: 'Bar' }),
  })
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

  it('is the typeface alone on one that is the whole window by itself, and the visitors’ frame for when it fails', async () => {
    const look = await lookHere(at(SALES), MARROW, false);
    expect(look).toEqual({ fonts: 'f', lost: { fonts: 'f', Start: 'Bar' } });
    expect(look?.sheets).toBeUndefined();
    expect(await lookHere(at(SALES), MARROW, false)).toBe(look);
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

/**
 * A portal's sales page hardly ever fails, and the visitors' frame is 36 kB in
 * the browser: it is taken along only when it is in the page already, drawn by
 * the server round a page that failed or left by the page they come from.
 */
describe('in the browser, the frame for when a sales page fails', () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.doMock('$app/environment', () => ({ browser: true, dev: false }));
    ({ lookHere } = await import('./frame'));
  });
  afterEach(() => {
    vi.doUnmock('$app/environment');
    vi.doMock('$app/environment', () => ({ browser: false, dev: true }));
    document.body.innerHTML = '';
  });

  it('is not fetched for one that opens by itself', async () => {
    document.body.innerHTML = '<div class="org-layout"></div>';
    expect(await lookHere(at(SALES), MARROW, false)).toEqual({ fonts: 'f' });
  });

  it('is here where the page has it', async () => {
    document.body.innerHTML =
      '<div class="org-layout" data-frame="visit"></div>';
    expect(await lookHere(at(SALES), MARROW, false)).toMatchObject({
      lost: { Start: 'Bar' },
    });
  });
});

/**
 * The org layout links the look's stylesheets only where it draws the look. In
 * the browser, so, they go with it, and have to be in again before the page
 * they come back to is drawn (`./sheet-is-here`).
 */
describe.each([
  {
    who: 'somebody inside, by way of the studio',
    isInside: true,
    sheet: 'look',
    drawn: HOME,
    undrawn: '/_org/[slug]/studio',
  },
  {
    who: 'a visitor, by way of a page of today’s',
    isInside: false,
    sheet: 'visit',
    drawn: PIECE,
    undrawn: `${HOME}/library`,
  },
])('out of the look and back: $who', ({ isInside, sheet, drawn, undrawn }) => {
  // The server's build and the browser's name one sheet differently.
  const served = `/assets/${sheet}.etltfc5n.css`;
  const address = `/assets/${sheet}.fffrnrgu.css`;
  const inThePage = (...names: string[]) =>
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(
      names.map((name) => ({
        href: location.origin + name,
      })) as unknown as StyleSheetList
    );
  const fetches = () => [
    ...document.head.querySelectorAll<HTMLLinkElement>('link[rel=preload]'),
  ];
  const fetched = () => fetches().map((link) => link.getAttribute('href'));
  const settle = () => new Promise((done) => setTimeout(done, 0));
  const move = async (id: string) => {
    const come = vi.fn();
    void lookHere(at(id), MARROW, isInside).then(come);
    await settle();
    return come;
  };
  /** Opened by the server and dressed by its link, then a move to where the look is not. */
  async function away() {
    inThePage(served);
    const first = await lookHere(at(drawn), MARROW, isInside);
    expect(first?.sheets).toEqual([address]);
    expect(fetched()).toEqual([]);
    inThePage();
    expect(await lookHere(at(undrawn), MARROW, isInside)).toBeNull();
    return first;
  }

  beforeEach(async () => {
    vi.resetModules();
    vi.doMock('$app/environment', () => ({ browser: true, dev: false }));
    vi.doMock('./drawn/sheets', () => ({ FONTS: 'f', SHEETS: [address] }));
    vi.doMock('./drawn/styles/visit.css?url', () => ({ default: address }));
    vi.doMock('./drawn/visit/Start.svelte', () => ({ default: 'Bar' }));
    vi.doMock('./drawn/visit/End.svelte', () => ({ default: 'Foot' }));
    vi.doUnmock('./drawn/visit');
    ({ lookHere } = await import('./frame'));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.head.innerHTML = '';
  });

  it('while the page has them a move is the same object, and nothing is fetched', async () => {
    inThePage(served);
    const first = await lookHere(at(drawn), MARROW, isInside);
    expect(await move(drawn)).toHaveBeenCalledWith(first);
    expect(await lookHere(at(drawn), MARROW, isInside)).toBe(first);
    expect(fetched()).toEqual([]);
  });

  it('back again, they are in before the page is drawn, and it is the same object', async () => {
    const first = await away();
    const come = await move(drawn);
    expect(fetched()).toEqual([address]);
    expect(come).not.toHaveBeenCalled();
    fetches()[0]?.dispatchEvent(new Event('load'));
    await settle();
    expect(come.mock.calls[0]?.[0]).toBe(first);
  });

  it('one that was dropped is another object, once, by the address it came by', async () => {
    const first = await away();
    const come = await move(drawn);
    fetches()[0]?.dispatchEvent(new Event('error'));
    await settle();
    fetches()[1]?.dispatchEvent(new Event('load'));
    await settle();
    const [, second = ''] = fetched();
    const again = come.mock.calls[0]?.[0];
    expect(again).not.toBe(first);
    expect(again).toEqual({ ...first, sheets: [second] });
    expect(second).toMatch(/\?again=\d+$/);
    // The page has it by that address now: nothing to fetch at the next move.
    inThePage(second);
    expect((await move(drawn)).mock.calls[0]?.[0]).toBe(again);
    expect(fetches()).toHaveLength(2);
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
