/** The list of sales pages: whoever builds a step from it can trust that it fits together. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_PORTAL_PAGE, isPortalPageId } from '../pure/portal-page';
import {
  PORTAL_PAGES,
  type PortalPageCard,
  TODAY_PAGE,
} from '../pure/portal-pages';
import { PORTAL_WORLD_IDS } from '../schemas/landing-page';

const pages: readonly PortalPageCard[] = PORTAL_PAGES;
const page = (id: string) => pages.find((one) => one.id === id);

describe('the list of sales pages', () => {
  it('names each page once, and only pages there are', () => {
    const ids = pages.map(({ id }) => id);
    expect(ids).toEqual([...new Set(ids)]);
    expect(
      ids.filter((id) => id !== TODAY_PAGE && !isPortalPageId(id))
    ).toEqual([]);
    expect(ids).toContain(DEFAULT_PORTAL_PAGE);
  });

  it("leaves every space today's page, and that one alone", () => {
    const every = pages.filter(({ offered }) => offered === 'every');
    expect(every.map(({ id }) => id)).toEqual([TODAY_PAGE]);
  });

  it.each(
    pages.map((one) => [one.id, one] as const)
  )('%s asks nothing it could not use', (_, {
    shows,
    needs,
    limits,
    upTo = {},
    best,
    questions,
  }) => {
    expect(needs.filter((field) => !shows.includes(field))).toEqual([]);
    expect(
      [...Object.keys(limits), ...Object.keys(upTo)].filter(
        (field) => !shows.some((s) => s === field)
      )
    ).toEqual([]);
    if (best) expect(best.from).toBeLessThanOrEqual(best.to);
    const keys = questions.map(({ key }) => key);
    expect(keys).toEqual([...new Set(keys)]);
    for (const one of questions)
      if (one.kind === 'choice')
        expect(['', ...one.options]).toContain(one.start);
  });

  it.each([
    'through',
    TODAY_PAGE,
  ])('offers every world there is on %s', (id) => {
    const world = page(id)?.questions.find(({ key }) => key === 'world');
    expect(world?.kind === 'choice' && [...world.options].sort()).toEqual(
      [...PORTAL_WORLD_IDS].sort()
    );
  });
});
