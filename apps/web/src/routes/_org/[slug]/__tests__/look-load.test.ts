/**
 * The org layout's own load, which every page of every space sits under. Kit
 * runs a load again at every move once it has read `route.id`: a space with
 * no look must never pay for that, and one with a look must not take an old
 * answer for a new one.
 */
import { LOOK_KEY } from '@codex/validation/pure';
import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
// A test's document fetches nothing, so nothing would ever be here.
vi.mock('$lib/look/sheet-is-here', () => ({
  sheetIsHere: (url: string) => url,
}));
vi.mock('$lib/look/drawn/sheets', () => ({ FONTS: 'f', SHEETS: ['s'] }));
vi.mock('$lib/look/drawn/lands', () => ({
  landOf: () => 'sea',
  groundOf: () => undefined,
}));
vi.mock('$lib/look/drawn/frame/Start.svelte', () => ({ default: 'Start' }));
vi.mock('$lib/look/drawn/frame/End.svelte', () => ({ default: 'End' }));
vi.mock('$lib/look/drawn/frame/ripple', () => ({ ripple: {} }));

import { load } from '../+layout';

const dataOf = (slug: string, look: string | null) => ({
  org: {
    slug,
    brandFineTune: {
      tokenOverrides: look ? JSON.stringify({ [LOOK_KEY]: look }) : null,
    },
  },
  inside: true,
  versions: { library: 1 },
});

/** One run of the load, and whether it read where it is, as Kit would note. */
async function run(data: object, id: string) {
  let asked = false;
  const route = {
    get id() {
      asked = true;
      return id;
    },
  };
  const given = await load({ data, route, depends: vi.fn() } as never);
  return { given, asked };
}
const FOR_YOU = '/_org/[slug]/(space)';
const NEW = '/_org/[slug]/(space)/new';
const STUDIO = '/_org/[slug]/studio';
/** Pages no look draws for a visitor (`FOR_VISITORS`, $lib/look/frame). */
const PEOPLE = '/_org/[slug]/(space)/creators';
const CHECKOUT = '/_org/[slug]/(space)/journeys/[journeySlug]/checkout';

describe('the org layout’s load', () => {
  it('never reads where it is in a space without a look, so no move runs it again', async () => {
    for (const data of [
      dataOf('studio-alpha', null),
      dataOf('studio-alpha', 'drawn'),
      dataOf('of-blood-and-bones', 'today'),
    ]) {
      const { given, asked } = await run(data, FOR_YOU);
      expect(given).toMatchObject({ look: null, versions: { library: 1 } });
      expect(asked).toBe(false);
    }
  });

  it('gives a space with a look the same object back when a move brings nothing new', async () => {
    const data = dataOf('of-blood-and-bones', 'drawn');
    const first = await run(data, FOR_YOU);
    expect(first.asked).toBe(true);
    expect((await run(data, NEW)).given).toBe(first.given);
  });

  it('gives a visitor today’s page, brand and all, where nothing is drawn for them', async () => {
    const data = {
      ...dataOf('of-blood-and-bones', 'drawn'),
      inside: false,
    };
    for (const place of [PEOPLE, CHECKOUT]) {
      expect((await run(data, place)).given).toMatchObject({ look: null });
    }
  });

  it('gives a new one when the server has answered again, or the look changes', async () => {
    const data = dataOf('of-blood-and-bones', 'drawn');
    const first = await run(data, FOR_YOU);
    const again = await run({ ...data, versions: { library: 2 } }, FOR_YOU);
    expect(again.given).not.toBe(first.given);
    expect(again.given).toMatchObject({ versions: { library: 2 } });
    const studio = await run(data, STUDIO);
    expect(studio.given).toMatchObject({ look: null });
    expect((await run(data, FOR_YOU)).given).toMatchObject({
      look: { Start: 'Start' },
    });
  });
});
