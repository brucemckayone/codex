// @vitest-environment node

/**
 * "Where you touch" as the server sends it, before any script has run: the
 * title, the price and the way in are already there, for every state a portal
 * can be in. It goes through the shell, so the words are made from the same
 * page data the route hands over.
 */
import { JSDOM } from 'jsdom';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import {
  PORTALS,
  type PortalState,
} from '$lib/portals/sales/__fixtures__/portals';
import type { SalesInput } from '$lib/portals/sales/chapters';
import { portalDocumentOf } from '$lib/portals/sales/document';
import { NOT_YET, UNREAD } from '$lib/portals/sales/facts';

vi.mock('$app/environment', () => ({ browser: false, dev: true }));
// The theatre is the app's own, and is not drawn until the film is pressed.
vi.mock('$lib/components/ui/IntroVideoModal/IntroVideoModal.svelte', () => ({
  default: () => {},
}));

const { default: SalesPage } = await import('../SalesPage.svelte');
const { default: Touch } = await import('./Touch.svelte');

const CHECKOUT = '/journeys/the-descent/checkout';
const STATES = Object.keys(PORTALS) as PortalState[];

function page(
  input: SalesInput,
  over: { signedIn?: boolean; builder?: string | null } = {}
) {
  const { body } = render(SalesPage, {
    props: {
      drawn: { id: 'touch', Shell: SalesPage, Page: Touch, sheets: [] },
      input,
      signedIn: false,
      checkout: CHECKOUT,
      sellPreview: Promise.resolve(null),
      builder: null,
      path: '/journeys/the-descent',
      ...over,
    },
  });
  const { document } = new JSDOM(body).window;
  const read = (el: Element | null | undefined) => {
    // As it is read out: without the second copy of the words that are written twice.
    const copy = el?.cloneNode(true) as Element | undefined;
    for (const twin of copy?.querySelectorAll('[aria-hidden]') ?? [])
      twin.remove();
    return copy?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  };
  return {
    document,
    all: (selector: string) => [...document.querySelectorAll(selector)],
    text: (selector = 'body') => read(document.querySelector(selector)),
    read,
  };
}

describe.each(
  STATES
)('every portal can be read with no script: %s', (state) => {
  const input: SalesInput = PORTALS[state];
  const shown = page(input);

  it('says its title once, as the heading of the page', () => {
    expect(shown.all('h1')).toHaveLength(1);
    expect(shown.text('h1')).toBe(input.course.title);
  });

  it('never shows the inside of the machine', () => {
    expect(shown.text()).not.toMatch(
      /undefined|null|NaN|Infinity|\[object|£\s*(?:$|[^\d])/
    );
  });

  it('names nothing twice, and everything pointed at is there', () => {
    const ids = shown.all('[id]').map((el) => el.id);
    expect(ids).toEqual([...new Set(ids)]);
    const wanted = [
      ...shown
        .all('a[href^="#"]')
        .map((a) => a.getAttribute('href')?.slice(1) ?? ''),
      ...shown
        .all('[aria-labelledby]')
        .map((el) => el.getAttribute('aria-labelledby') ?? ''),
    ];
    expect(wanted.filter((id) => !ids.includes(id))).toEqual([]);
  });

  it('has no empty heading, link, button or row', () => {
    const empty = shown
      .all('h1, h2, h3, a, button, li, summary, blockquote, figcaption')
      .filter(
        (el) =>
          !shown.read(el) &&
          !el.matches('[aria-label]') &&
          !el.querySelector('[aria-label]')
      );
    expect(empty.map((el) => el.outerHTML)).toEqual([]);
  });

  it('prints everything the document holds', () => {
    const doc = portalDocumentOf(input);
    const ways = doc.offer.state === 'open' ? doc.offer.ways : [];
    // Not words, or said in the page's own way.
    const other = ['offer', 'cover', 'film', 'totals', 'image', 'num', 'kind'];
    const held: string[] = [];
    const read = (value: unknown): void => {
      if (typeof value === 'string') held.push(value);
      else if (value && typeof value === 'object')
        for (const [key, own] of Object.entries(value))
          if (!other.includes(key)) read(own);
    };
    read(doc);
    // With one way in, its own name is said only when somebody gave it one.
    read(
      ways.filter((way) => ways.length > 1 || way.own).map((way) => way.name)
    );
    const said = shown.text();
    expect(
      held.filter((text) => !said.includes(text.replace(/\s+/g, ' ').trim()))
    ).toEqual([]);
  });

  it('names every stage and every practice, in order', () => {
    const { stages } = input;
    expect(shown.all('.stage')).toHaveLength(stages.length);
    expect(shown.all('.row h3').map(shown.read)).toEqual(
      stages.flatMap((stage) => stage.practices.map((one) => one.title))
    );
  });
});

describe('the price and the way in', () => {
  const ways = (input: SalesInput) => {
    const { document, all, read } = page(input);
    const form = document.querySelector('form');
    return {
      form,
      offers: all('form input[name=offer]').map((el) => ({
        value: el.getAttribute('value'),
        checked: el.hasAttribute('checked'),
        says: read(el.closest('label')),
      })),
    };
  };

  it('is a plain form to the checkout, with every way in the offer and one chosen', () => {
    const { form, offers } = ways(PORTALS.full);
    expect(form?.getAttribute('method')).toBe('get');
    expect(form?.getAttribute('action')).toBe(CHECKOUT);
    expect(form?.querySelector('button[type=submit]')).not.toBeNull();
    expect(offers.filter((one) => one.checked)).toHaveLength(1);
    expect(offers[0]?.checked).toBe(true);
    expect(offers.map((one) => one.says).join(' | ')).toMatch(
      /£4\.99 a month.*£75 a month.*£750 a year.*£898 once/
    );
    expect(new Set(offers.map((one) => one.value)).size).toBe(offers.length);
  });

  it('follows the offer: another price is another page', () => {
    const { purchase, ...others } = PORTALS.full.offer;
    const { offers } = ways({
      ...PORTALS.full,
      offer: { ...others, purchase: { ...purchase, priceCents: 1234 } },
    });
    const said = offers.map((one) => one.says).join(' | ');
    expect(said).toContain('£12.34 once');
    expect(said).not.toContain('£898');
  });

  it('says the price once when there is one way in, and still sends which it is', () => {
    const shown = page(PORTALS.dear);
    expect(shown.text('#ways').match(/£/g)).toHaveLength(2);
    expect(shown.text('.cost')).toBe('£1,249.99 once');
    expect(shown.text('.pay button')).toBe('Begin for £1,249.99');
    const [offer, ...more] = ways(PORTALS.dear).offers;
    expect(more).toEqual([]);
    expect(offer?.value).toBeTruthy();
    // A membership has a name, and somebody who joins it is told which.
    const { tiers } = PORTALS.full.offer;
    const member = page({
      ...PORTALS.two,
      offer: { ...PORTALS.closed.offer, paths: ['tier'], tiers },
    });
    expect(member.text('#ways')).toContain('Soul Path');
  });

  it('knows how wide its price is, so that none runs off a phone', () => {
    const wide = (input: SalesInput) =>
      Number(
        page(input)
          .document.querySelector('.cost b')
          ?.getAttribute('style')
          ?.match(/--em:\s*([\d.]+)/)?.[1]
      );
    expect(wide(PORTALS.dear)).toBeGreaterThan(1.4 * wide(PORTALS.two));
    // On a screen of 320, with 20 on either side, in letters of 24 or more.
    expect(280 / wide(PORTALS.dear)).toBeGreaterThan(24);
  });

  it.each([
    'bare',
    'closed',
  ] as const)('sells nothing when there is no way in: %s', (state) => {
    const shown = page(PORTALS[state]);
    expect(shown.text('#ways')).toContain(NOT_YET);
    expect(shown.text('#price').split(NOT_YET)).toHaveLength(2);
    expect(shown.all('form')).toHaveLength(0);
    expect(shown.all(`[href^="${CHECKOUT}"]`)).toHaveLength(0);
    expect(shown.text()).not.toContain('£');
  });

  it('says a price it could not read is unread, not that the portal is closed', () => {
    const shown = page(PORTALS.unread);
    expect(shown.text('#ways')).toContain(UNREAD);
    expect(shown.text()).not.toContain(NOT_YET);
    expect(shown.text()).not.toContain('£');
    expect(shown.all(`#ways a[href="${CHECKOUT}"]`)).toHaveLength(1);
  });

  it('offers no second payment to somebody whose first is disputed', () => {
    const shown = page(PORTALS.paused);
    expect(shown.all('form')).toHaveLength(0);
    expect(shown.all(`[href^="${CHECKOUT}"]`)).toHaveLength(0);
    expect(shown.text('#ways')).not.toBe('');
  });
});

describe('a portal with little or much in it', () => {
  it('has a small bar to say where you are, or to buy; not when it can do neither', () => {
    expect(page(PORTALS.bare).all('nav.bar')).toHaveLength(0);
    expect(page(PORTALS.closed).all('nav.bar')).toHaveLength(1);
    const { stages } = PORTALS.bare;
    expect(page({ ...PORTALS.two, stages }).all('nav.bar')).toHaveLength(1);
  });

  it('marks each stage in the bar while there is room for a thumb on each', () => {
    const { stages } = PORTALS.many;
    const bar = (n: number) => {
      const shown = page({ ...PORTALS.many, stages: stages.slice(0, n) });
      return [
        shown.all('nav.bar ol:not(.roomy) a').length,
        shown.all('nav.bar ol.roomy a').length,
        shown.text('nav.bar .count'),
      ];
    };
    expect(bar(4)).toEqual([4, 0, '']);
    // On a phone they give way to a count, and with more of them everywhere.
    expect(bar(6)).toEqual([0, 6, 'six stages']);
    expect(bar(12)).toEqual([0, 0, 'twelve stages']);
  });

  it('counts the stages only when there is more than one to count', () => {
    expect(page(PORTALS.two).text('#stage-1 .sum')).toBe(
      'The first of two stages. Two practices.'
    );
    expect(page(PORTALS.bare).text('#stage-1 .sum')).toBe(
      'One practice, 9 min.'
    );
  });

  it('names the guide, and what they are, in a sentence', () => {
    expect(page(PORTALS.full).text('.by p')).toBe(
      'Somatic guide. Leads you through.'
    );
  });

  it('has no wall, and no bar, before it has a stage; it still sells', () => {
    const shown = page(PORTALS.empty);
    expect(shown.all('canvas, nav.bar, #whole')).toHaveLength(0);
    expect(shown.all('form')).toHaveLength(1);
  });

  it('puts a long stage behind one press, all of it already in the page', () => {
    const shown = page(PORTALS.many);
    const more = shown.all('details');
    expect(more).toHaveLength(1);
    expect(shown.read(more[0]?.querySelector('summary'))).toContain(
      'Show the other ten'
    );
    expect(more[0]?.querySelectorAll('.row')).toHaveLength(10);
  });

  it('shows the drawing made from the cover, on paper; the photograph without one', () => {
    const cover = 'https://cdn.example/c/covers/1600x900-0a1b2c3d/md.webp';
    const shown = (coverEngraving: SalesInput['course']['coverEngraving']) =>
      page({
        ...PORTALS.two,
        course: { ...PORTALS.two.course, coverImageUrl: cover, coverEngraving },
      })
        .all('.cover img')
        .map((img) => [
          img.getAttribute('src'),
          img.getAttribute('alt'),
          img.getAttribute('srcset')?.split(', ').length ?? 0,
          img.hasAttribute('sizes'),
        ]);
    const paper = 'https://cdn.example/ink1-00000000-paper.webp';
    const dark = 'https://cdn.example/ink1-00000000-dark.webp';
    const alt = 'The cover of Stillness';
    expect(shown({ paper, dark, inks: 'ink1' })).toEqual([
      [paper, alt, 0, false],
    ]);
    expect(shown(null)).toEqual([
      [cover.replace('/md.', '/xl.'), alt, 4, true],
    ]);
    expect(page(PORTALS.two).all('.cover')).toHaveLength(0);
  });

  it('writes what a creator typed as words, never as part of the page', () => {
    const title = '<img src=x onerror=alert(1)> & "quotes"';
    const shown = page({
      ...PORTALS.two,
      course: { ...PORTALS.two.course, title },
    });
    expect(shown.text('h1')).toBe(title);
    expect(shown.all('img[src=x]')).toHaveLength(0);
  });
});

describe('who is looking', () => {
  it('asks a stranger to sign in, and brings them back here', () => {
    const { document } = page(PORTALS.two);
    expect(
      document.querySelector('.top a[href^="/login"]')?.getAttribute('href')
    ).toBe('/login?redirect=%2Fjourneys%2Fthe-descent');
  });

  it('does not ask somebody who is signed in', () => {
    const shown = page(PORTALS.two, { signedIn: true });
    expect(shown.all('a[href^="/login"]')).toHaveLength(0);
    expect(shown.all('.top a[href="/you"]')).toHaveLength(1);
  });

  it('shows the way back to the builder to its manager only', () => {
    const builder = '/studio/journeys/1';
    expect(page(PORTALS.two).all('.dp-draft')).toHaveLength(0);
    expect(
      page(PORTALS.two, { builder }).all(`.dp-draft[href="${builder}"]`)
    ).toHaveLength(1);
  });

  it('keeps room for the film while nobody knows yet what a press plays', () => {
    const play = page(PORTALS.full).all('button.play');
    expect(play).toHaveLength(1);
    expect(play[0]?.hasAttribute('data-wait')).toBe(true);
    expect(page(PORTALS.two).all('button.play')).toHaveLength(0);
  });
});
