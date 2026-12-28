// @vitest-environment node

/**
 * The route, for a space whose look is drawn and for one whose is not: the
 * same load draws one page or the other, and what the route itself says (its
 * head, its structured data) is the same whichever it is.
 */
import { JSDOM } from 'jsdom';
import type { ComponentProps } from 'svelte';
import { render } from 'svelte/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { drawnSalesPage } from '$lib/components/portal-page/drawn';
import { samplePage } from '$lib/page-builder/kit/model/sample';
import { PORTALS } from '$lib/portals/sales/__fixtures__/portals';
import { OFF_SALE } from '$lib/portals/sales/facts';

const { urlRef } = vi.hoisted(() => ({
  urlRef: { current: null as URL | null },
}));
vi.mock('$app/environment', () => ({ browser: false, dev: true }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return urlRef.current;
    },
  },
}));
vi.mock('$lib/remote/journeys.remote', () => ({ requestCourseFilm: vi.fn() }));

const { default: Page } = await import('../+page.svelte');

const ADDRESS = 'http://of-blood-and-bones.lvh.me:3010/journeys/the-descent';
const drawnSpace = {
  slug: 'of-blood-and-bones',
  brandFineTune: {
    tokenOverrides: JSON.stringify({ 'org-look': 'drawn' }),
  },
};
const drawn = await drawnSalesPage(
  {
    depends: () => {},
    params: { slug: drawnSpace.slug },
    parent: async () => ({ org: drawnSpace }),
  },
  { page: 'touch' }
);
const { full } = PORTALS;

function open({ offSale, ...over }: Record<string, unknown> = {}) {
  const data = {
    coursePage: {
      page: { id: 'page-1', slug: 'the-descent', sections: [] },
      course: { id: 'course-1', slug: 'the-descent', ...full.course },
      stages: full.stages,
      testimonials: [],
      ...(offSale ? { offSale } : {}),
    },
    kitPage: { ...samplePage('bold', ['hero', 'pricing']) },
    offer: full.offer,
    enrolled: false,
    disputeHold: null,
    draftPreview: false,
    pageMeta: { description: 'Down, and back.' },
    org: { id: 'org-1', name: 'MARROW' },
    user: null,
    sellPreview: Promise.resolve(null),
    drawn,
    ...over,
  };
  const { head, body } = render(Page, {
    props: { data } as unknown as ComponentProps<typeof Page>,
  });
  const { document } = new JSDOM(
    `<html><head>${head}</head><body>${body}</body></html>`
  ).window;
  return {
    document,
    count: (selector: string) => document.querySelectorAll(selector).length,
    text: (selector: string) =>
      document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ') ?? '',
    /** The prices a search engine is told. */
    told: () => {
      const said = document.querySelector('[type="application/ld+json"]');
      const { offers = [] } = JSON.parse(said?.textContent ?? '{}');
      return (offers as { price: string }[]).map(({ price }) => +price).sort();
    },
  };
}

beforeEach(() => {
  urlRef.current = new URL(ADDRESS);
});

describe('which page is drawn', () => {
  it('draws the drawn page in a drawn space, and not a piece of the other', () => {
    const { count } = open();
    expect(count('.dp-touch')).toBe(1);
    expect(count('h1')).toBe(1);
    expect(count('[class^="pp-"]')).toBe(0);
  });

  it("draws today's page everywhere else, and not a piece of the drawn one", () => {
    const { count } = open({ drawn: null });
    expect(count('[class^="dp-"]')).toBe(0);
    expect(count('[class^="pp-"]')).toBeGreaterThan(0);
  });
});

describe('what the route says is the same for both', () => {
  it('its title, its address and its prices', () => {
    const [one, other] = [open(), open({ drawn: null })];
    for (const page of [one, other]) {
      expect(page.text('title')).toBe(full.course.title);
      expect(
        page.document.querySelector('link[rel=canonical]')?.getAttribute('href')
      ).toBe(ADDRESS);
    }
    expect(one.told()).toEqual(other.told());
    expect(one.told()).toHaveLength(4);
  });

  it('sells nothing off sale, there or to a search engine, whatever offer is kept', () => {
    for (const page of [{}, { drawn: null }]) {
      const { document, told, count } = open({ ...page, offSale: true });
      expect(document.body.textContent).toContain(OFF_SALE);
      expect(document.body.textContent).not.toContain('£');
      expect(count('form[action*="/checkout"], a[href*="/checkout"]')).toBe(0);
      expect(count('meta[property^="product:price"]')).toBe(0);
      expect(told()).toEqual([]);
    }
  });

  it('and every price it tells a search engine is on the page', () => {
    const page = open();
    for (const price of page.told())
      expect(page.text('#ways')).toContain(
        `£${Number.isInteger(price) ? price : price.toFixed(2)}`
      );
  });
});

describe('who is looking at it', () => {
  const checkout = 'form[action*="/checkout"], a[href*="/checkout"]';

  it('sells to a visitor, not to somebody whose payment is disputed', () => {
    expect(open().count(checkout)).toBeGreaterThan(0);
    expect(open({ disputeHold: 'purchase_dispute' }).count(checkout)).toBe(0);
  });

  it('shows its manager what a visitor sees, under ?preview', () => {
    urlRef.current = new URL(`${ADDRESS}?preview=1`);
    const page = open({ disputeHold: 'purchase_dispute' });
    expect(page.count(checkout)).toBeGreaterThan(0);
    expect(page.count('meta[name=robots][content*=noindex]')).toBe(1);
  });

  it('links a draft back to the builder, and says it is one', () => {
    const page = open({ draftPreview: true });
    expect(page.count('.dp-draft[href="/studio/journeys/page-1/page"]')).toBe(
      1
    );
    expect(page.text('title')).toMatch(/^Draft/);
    expect(open().count('.dp-draft')).toBe(0);
  });
});
