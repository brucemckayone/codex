// @vitest-environment node

/**
 * What every drawn sales page holds, as the server sends it, before any script
 * has run: the title, the price and the way in are already there, for every
 * state a portal can be in. A page is named here when it is drawn.
 */
import type { Component } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import {
  PORTALS,
  type PortalState,
} from '$lib/portals/sales/__fixtures__/portals';
import type { SalesInput } from '$lib/portals/sales/chapters';
import { portalDocumentOf } from '$lib/portals/sales/document';
import { DRAWN_PAGES } from '$lib/portals/sales/drawn-pages';
import { NOT_YET, OFF_SALE, UNREAD } from '$lib/portals/sales/facts';
import type { DrawnPageProps } from './props';

vi.mock('$app/environment', () => ({ browser: false, dev: true }));
// The theatre is the app's own, and is not drawn until the film is pressed.
vi.mock('$lib/components/ui/IntroVideoModal/IntroVideoModal.svelte', () => ({
  default: () => {},
}));

const { CHECKOUT, serverPage } = await import('./__fixtures__/server-page');
const { appSays, pageFiles, saidIn, shell } = await import(
  './__fixtures__/sheets'
);
const PAGES: Record<string, Component<DrawnPageProps>> = {
  touch: (await import('./touch/Touch.svelte')).default,
  gathering: (await import('./gathering/Gathering.svelte')).default,
  around: (await import('./around/Around.svelte')).default,
  light: (await import('./light/Light.svelte')).default,
  between: (await import('./between/Between.svelte')).default,
  through: (await import('./through/Through.svelte')).default,
};
const STATES = Object.keys(PORTALS) as PortalState[];
/** What says where a thing stands, and how wide. */
const PLACE =
  /^(width|left|right|top|position|display|columns|grid-column|margin-(left|right))$/;
/** Of the app's own dress, what a drawn page may keep: a colour that changes softly under the pointer. */
const KEPT = /^(transition|cursor)$/;
/** What an element has from the one round it. */
const HANDED_DOWN =
  /^(font-|line-height$|letter-spacing$|color$|text-(align|wrap)$)/;
/** All that a rule may call it by: `font` says the weight too. */
const namesOf = (property: string): string[] => [
  property,
  ...(/^(font-|line-height$)/.test(property) ? ['font'] : []),
  ...(/^(margin|padding|border)-/.test(property)
    ? [
        property.split('-')[0],
        property.replace(/-(left|right)$/, '-inline'),
        property.replace(/-(top|bottom)$/, '-block'),
      ]
    : []),
];

it('asks this of every page that is offered', () => {
  expect(Object.keys(PAGES)).toEqual(expect.arrayContaining([...DRAWN_PAGES]));
});

describe.each(Object.keys(PAGES))('%s', (name) => {
  const page = (
    input: SalesInput,
    over?: { signedIn?: boolean; builder?: string | null }
  ) => serverPage(PAGES[name], input, over);

  describe.each(STATES)('can be read with no script: %s', (state) => {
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

    it('has a space after every sentence', () => {
      const run = shown
        .all('p, a, button, summary, footer, h2')
        .map((el) => shown.read(el))
        .filter((says) => /[a-z][.,:?][A-Z][a-z]|\bAll thestages/.test(says));
      expect(run).toEqual([]);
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

    it('counts no practices where there are none, and says every stage only of more than one', () => {
      expect(shown.text()).not.toMatch(/\bno\s+practices/i);
      const promised = /every stage/i.test(shown.text('#price'));
      if (input.stages.length < 2) expect(promised).toBe(false);
      // Nothing is left behind of what is not said: no lone stop, no empty count.
      const left = shown
        .all('.num, .count, .pace, .lead')
        .filter((el) => /^[\s.,]*$/.test(el.textContent ?? ''))
        // What is said aloud later is empty until then.
        .filter(
          (el) => !el.closest('[aria-hidden], [role=status], [aria-live]')
        )
        .filter((el) => !el.children.length);
      expect(left.map((el) => el.outerHTML)).toEqual([]);
    });

    it('prints everything the document holds', () => {
      const doc = portalDocumentOf(input);
      const ways = doc.offer.state === 'open' ? doc.offer.ways : [];
      // Not words, or said in the page's own way.
      const other = [
        'offer',
        'cover',
        'film',
        'totals',
        'image',
        'num',
        'kind',
      ];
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
      expect(shown.all('.stage li h3').map(shown.read)).toEqual(
        stages.flatMap((stage) => stage.practices.map((one) => one.title))
      );
    });
  });

  /**
   * Where a creator's own words stand, for the maker: somebody presses them and
   * types. It counts letters, so a marked element says that text and nothing
   * else, and what is written twice is marked where it is read. A text that
   * stands in several pieces has one mark on each, in order.
   */
  describe('marks each of the creator’s words where it stands', () => {
    const letters = (words: string) => words.replace(/\s+/g, '');
    it.each(STATES)('%s', (state) => {
      const doc = portalDocumentOf(PORTALS[state]);
      const { guide, forYou } = doc;
      const words: [string, string | null | undefined][] = [
        ['line', doc.line],
        ['forYou', forYou?.say],
        ['forYou', forYou?.more],
        ...doc.after.map(({ text, at }): [string, string] => [
          `after.${at}`,
          text,
        ]),
        ['needs', doc.needs],
        ['guide.name', guide?.name],
        ['guide.role', guide?.role],
        ['guide.words', guide?.words],
        ...doc.voices.flatMap(({ text, by, at }): [string, string][] => [
          [`voices.${at}.text`, text],
          [`voices.${at}.by`, by],
        ]),
        ...doc.faq.flatMap(({ q, a, at }): [string, string][] => [
          [`faq.${at}.question`, q],
          [`faq.${at}.answer`, a],
        ]),
        ...doc.stages.flatMap((stage, i): [string, string | null][] => [
          [`stages.${i}.name`, stage.name],
          [`stages.${i}.gloss`, stage.gloss],
          [`stages.${i}.about`, stage.about],
        ]),
      ];
      const written = new Map<string, string>();
      for (const [key, says] of words)
        if (says) written.set(key, (written.get(key) ?? '') + letters(says));
      const marked = page(PORTALS[state]).all('[data-word]');
      const read = new Map<string, string>();
      for (const el of marked) {
        const key = el.getAttribute('data-word') ?? '';
        read.set(key, (read.get(key) ?? '') + letters(el.textContent ?? ''));
      }
      expect(Object.fromEntries(read)).toEqual(Object.fromEntries(written));
      expect(marked.filter((el) => el.closest('[aria-hidden="true"]'))).toEqual(
        []
      );
    });
  });

  it('numbers a mark by what was given, so that what is typed lands in it', () => {
    const says = Object.fromEntries(
      page(PORTALS.writing)
        .all('[data-word]')
        .map((el) => [
          el.getAttribute('data-word') ?? '',
          el.textContent?.replace(/\s+/g, ' ').trim(),
        ])
    );
    // The first and the third of each are empty: they are not shown, and they count.
    expect(says).toMatchObject({
      'after.1': 'You will know how to go down.',
      'after.3': 'And come back.',
      'voices.1.text': 'I was not afraid of it.',
      'voices.3.by': 'Walker 3',
      // The section's own come after the course's four.
      'voices.5.text': 'It is slower than you want it to be.',
      'voices.7.by': 'Another',
      'faq.1.question': 'Do I need to have done this before?',
      'faq.3.answer': 'Yes, and then it is not.',
      'stages.1.name': 'The dark',
      'stages.2.gloss': 'Come back up, changed.',
    });
    expect(
      Object.keys(says).filter((key) =>
        /^(after|faq)\.[02]\b|^voices\.[0246]\b/.test(key)
      )
    ).toEqual([]);
  });

  it('says where the reader is, from the first moment', () => {
    expect(page(PORTALS.full).all('[data-here]')).toHaveLength(1);
    expect(page(PORTALS.full).all('.dp > [data-here="start"]')).toHaveLength(1);
  });

  describe('what to have ready', () => {
    const SAYS = /What you need|have ready|What do I need\?/i;
    const needs = 'A quiet room, and a candle.';

    it.each([
      'full',
      'closed',
      'unread',
      'paused',
      'empty',
    ] as const)('is said once, and what it is, whether or not there is a way in: %s', (state) => {
      const says = page({ ...PORTALS[state], needs }).text();
      expect(says.split(needs)).toHaveLength(2);
      expect(says.match(new RegExp(SAYS, 'gi'))).toHaveLength(1);
    });

    it.each([
      'closed',
      'dear',
      'empty',
    ] as const)('leaves nothing behind when nobody wrote it: %s', (state) => {
      const without = page(PORTALS[state]);
      expect(without.text()).not.toMatch(SAYS);
      const blank = page({ ...PORTALS[state], needs: '  ' });
      expect(blank.document.body.innerHTML).toBe(
        without.document.body.innerHTML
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
      expect(shown.text('#price').match(/£/g)).toHaveLength(2);
      expect(shown.text('#price [aria-live]')).toBe('£1,249.99 once');
      expect(shown.text('#price [type=submit]')).toBe('Begin for £1,249.99');
      const [offer, ...more] = ways(PORTALS.dear).offers;
      expect(more).toEqual([]);
      expect(offer?.value).toBeTruthy();
      // A membership has a name, and somebody who joins it is told which.
      const { tiers } = PORTALS.full.offer;
      const member = page({
        ...PORTALS.two,
        offer: { ...PORTALS.closed.offer, paths: ['tier'], tiers },
      });
      expect(member.text('#price')).toContain('Soul Path');
    });

    // Four of five pages once had their price in body letters: each page's own `p` weighed more than the shell's rule for large figures.
    it('says a price as large as its sheet has it, whatever else it says of a paragraph', () => {
      const sheet = pageFiles.find((one) => one.name === name)?.sheet ?? '';
      const said = [...saidIn(shell), ...saidIn(sheet)].filter(
        ({ selector }) => !selector.includes('::')
      );
      const large = [PORTALS.full, PORTALS.two].flatMap((input) =>
        page(input).all('#price .dp-fit')
      );
      // Some pages say it large only where there is one way to pay.
      expect(large.length).toBeGreaterThan(0);
      for (const price of large) {
        const about = said.filter(({ selector }) => price.matches(selector));
        const size = about
          .filter(({ property }) => /^font(-size)?$/.test(property))
          .reduce((most, one) => (one.weight >= most.weight ? one : most));
        expect(size.value).toContain('var(--large)');
        expect(about.map(({ property }) => property)).toEqual(
          expect.arrayContaining(['--large', '--room'])
        );
      }
    });

    // The gathering's practices once stood in a column 88 px wide on every phone: the width for a wide window was said with one class more.
    it('says nothing for a phone that a rule for every window outweighs', () => {
      const sheet = pageFiles.find((one) => one.name === name)?.sheet ?? '';
      const said = [...saidIn(shell), ...saidIn(sheet)].filter(
        ({ selector }) => !selector.includes('::')
      );
      const lost = new Set<string>();
      for (const input of [PORTALS.full, PORTALS.many, PORTALS.two]) {
        const shown = page(input);
        const root = shown.document.querySelector(`.dp-${name}`);
        // As it is while its drawing runs.
        for (const run of ['placed', 'held', 'run', 'walk'])
          root?.setAttribute(`data-${run}`, '');
        const met = new Map<string, Set<Element>>();
        const of = (selector: string) => {
          const had = met.get(selector) ?? new Set(shown.all(selector));
          met.set(selector, had);
          return had;
        };
        const PHONE = /^@media \(max-width: \d+px\)$/;
        const here = said.filter(
          ({ media, property }) =>
            PLACE.test(property) &&
            (!media.includes('width') || PHONE.test(media))
        );
        for (const property of new Set(here.map((one) => one.property)))
          for (const el of shown.all('.dp *')) {
            const about = here.filter(
              (one) => one.property === property && of(one.selector).has(el)
            );
            const own = about.filter(({ media }) => PHONE.test(media));
            if (!own.length) continue;
            const wins = about.reduce((most, one) =>
              one.weight >= most.weight ? one : most
            );
            if (!wins.media)
              lost.add(
                `${property}: ${own[own.length - 1].value} (${own[own.length - 1].selector}) loses to ${wins.value} (${wins.selector})`
              );
          }
      }
      expect([...lost]).toEqual([]);
    });

    // On a phone the button at the foot once stood over the link the keyboard had come to, ring and all.
    it('brings what the keyboard goes to clear of the bars', () => {
      const sheet = pageFiles.find((one) => one.name === name)?.sheet ?? '';
      const said = [...saidIn(shell), ...saidIn(sheet)].filter(({ property }) =>
        /^scroll-margin(-block)?$/.test(property)
      );
      const shown = page(PORTALS.full);
      const under = shown
        .all('.dp :is(a[href], button, summary, input:not([type=hidden]))')
        .filter((el) => {
          const about = said.filter(({ selector }) => el.matches(selector));
          if (!about.length) return true;
          const { value } = about.reduce((most, one) =>
            one.weight >= most.weight ? one : most
          );
          const sides = value
            .split(' ')
            .map((v) => Number.parseFloat(v) * (v.endsWith('rem') ? 16 : 1));
          return Math.min(sides[0], sides[2] ?? sides[0]) < 80;
        });
      expect(under.map((el) => el.outerHTML.slice(0, 90))).toEqual([]);
    });

    // A button's own thin edge was once drawn as a shadow, which is what the dark half of the ring is.
    it('leaves the ring of the keyboard alone, both halves of it', () => {
      const sheet = pageFiles.find((one) => one.name === name)?.sheet ?? '';
      const RING = /^(outline(-.+)?|box-shadow)$/;
      const ring = saidIn(shell).filter(
        ({ selector, property }) =>
          RING.test(property) &&
          selector.includes(':focus-visible') &&
          !selector.includes('tabindex')
      );
      expect(ring.map(({ property }) => property)).toEqual(
        expect.arrayContaining(['outline', 'box-shadow'])
      );
      const least = Math.min(...ring.map(({ weight }) => weight));
      const over = saidIn(sheet).filter(
        ({ selector, property, weight }) =>
          RING.test(property) &&
          weight >= least &&
          !selector.includes('::') &&
          !selector.includes(':focus-visible')
      );
      const shown = page(PORTALS.full);
      const pressed = shown.all('.dp :is(a[href], button, summary, label)');
      expect(
        over
          .filter(({ selector }) => pressed.some((el) => el.matches(selector)))
          .map(({ selector, property }) => `${selector}: ${property}`)
      ).toEqual([]);
    });

    // The rows of every price list once stood in 500 for 400: the app says that of each label, and nobody had taken it back.
    it('wears nothing the app says of plain elements, unless it says so itself', () => {
      const sheet = pageFiles.find((one) => one.name === name)?.sheet ?? '';
      const asked = new Set(
        appSays.flatMap(({ property }) => namesOf(property))
      );
      const own = [...saidIn(shell), ...saidIn(sheet)].filter(
        ({ selector, property }) =>
          asked.has(property) && !selector.includes('::')
      );
      const worn = new Set<string>();
      for (const input of [PORTALS.full, PORTALS.many, PORTALS.two]) {
        const shown = page(input);
        const root = shown.document.querySelector('.dp');
        const known = new Map<Element, Set<string>>();
        /** What the page itself says of an element. */
        const mine = (el: Element) => {
          const had = known.get(el);
          if (had) return had;
          const found = own.filter(({ selector }) => el.matches(selector));
          const said = new Set(found.map(({ property }) => property));
          known.set(el, said);
          return said;
        };
        const says = (el: Element, property: string) =>
          namesOf(property).some((one) => mine(el).has(one));
        const words = shown
          .all('.dp *')
          .filter((el) => shown.read(el) && !el.closest('.vh'));
        for (const el of words) {
          const bare = [...el.childNodes].some(
            (node) => node.nodeType === 3 && node.textContent?.trim()
          );
          for (const { selector, property, value } of appSays) {
            if (KEPT.test(property)) continue;
            // What letters look like comes from the nearest that says it, whoever that is.
            let at: Element | null = el;
            if (HANDED_DOWN.test(property)) {
              if (!bare) continue;
              while (at && at !== root && !says(at, property)) {
                if (at.matches(selector)) break;
                at = at.parentElement;
              }
              if (at === root) at = null;
            }
            if (at?.matches(selector) && !says(at, property))
              worn.add(`${at.tagName.toLowerCase()} ${property}: ${value}`);
          }
        }
      }
      expect([...worn]).toEqual([]);
    });

    // A space between letters is worked out where it is said, and handed down in pixels: said round the large letters, it is that of small ones.
    it('says the space between large letters where it says how large they are', () => {
      const sheet = pageFiles.find((one) => one.name === name)?.sheet ?? '';
      const said = [...saidIn(shell), ...saidIn(sheet)].filter(
        ({ selector, value }) => !selector.includes('::') && value !== 'inherit'
      );
      /** The nearest one round these letters that says it for itself. */
      const from = (letters: Element, what: RegExp) => {
        let el: Element | null = letters;
        while (
          el &&
          !said.some(
            ({ property, selector }) =>
              what.test(property) && el?.matches(selector)
          )
        )
          el = el.parentElement;
        return el;
      };
      const shown = page(PORTALS.two);
      const title = shown.all('h1, h1 *').findLast((el) => {
        const own = [...el.childNodes].some(
          (node) => node.nodeType === 3 && node.textContent?.trim()
        );
        return own && !el.closest('.vh');
      });
      const large = [
        title,
        ...shown.all('#price .dp-fit, #price .dp-fit .per'),
      ];
      expect(large.length).toBeGreaterThan(1);
      for (const letters of large) {
        if (!letters) throw new Error('There is no title');
        const size = from(letters, /^font(-size)?$/);
        expect(size?.contains(from(letters, /^letter-spacing$/))).toBe(true);
      }
    });

    it('knows how wide its price is, so that none runs off a phone', () => {
      const wide = (input: SalesInput) =>
        Number(
          page(input)
            .document.querySelector('#price .dp-fit')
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
      expect(shown.text('#price')).toContain(NOT_YET);
      expect(shown.text('#price').split(NOT_YET)).toHaveLength(2);
      expect(shown.all('form')).toHaveLength(0);
      expect(shown.all(`[href^="${CHECKOUT}"]`)).toHaveLength(0);
      expect(shown.text()).not.toContain('£');
    });

    it('says of one that was on sale that nobody new can join, not "yet"', () => {
      const shown = page(PORTALS.offSale);
      expect(shown.text('#price').split(OFF_SALE)).toHaveLength(2);
      expect(shown.text()).not.toContain(NOT_YET);
      expect(shown.text()).not.toContain('£');
      expect(shown.all('form')).toHaveLength(0);
      expect(shown.all(`[href^="${CHECKOUT}"]`)).toHaveLength(0);
    });

    it('says a price it could not read is unread, not that the portal is closed', () => {
      const shown = page(PORTALS.unread);
      expect(shown.text('#price')).toContain(UNREAD);
      expect(shown.text()).not.toContain(NOT_YET);
      expect(shown.text()).not.toContain('£');
      expect(shown.all(`#price a[href="${CHECKOUT}"]`)).toHaveLength(1);
    });

    it('offers no second payment to somebody whose first is disputed', () => {
      const shown = page(PORTALS.paused);
      expect(shown.all('form')).toHaveLength(0);
      expect(shown.all(`[href^="${CHECKOUT}"]`)).toHaveLength(0);
      expect(shown.text('#price')).not.toBe('');
    });
  });

  describe('a portal with little or much in it', () => {
    it('names the guide, and what they are, in a sentence', () => {
      expect(page(PORTALS.full).text('.by')).toContain(
        'Somatic guide. Leads you through.'
      );
    });

    it('shows the drawing made from the cover, on paper; the photograph without one', () => {
      const cover = 'https://cdn.example/c/covers/1600x900-0a1b2c3d/md.webp';
      const shown = (coverEngraving: SalesInput['course']['coverEngraving']) =>
        page({
          ...PORTALS.two,
          course: {
            ...PORTALS.two.course,
            coverImageUrl: cover,
            coverEngraving,
          },
        })
          .all('#price img')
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
      expect(page(PORTALS.two).all('#price img')).toHaveLength(0);
    });

    it('keeps the room of its cover before it comes, whether or not its address says its size', () => {
      const room = (coverImageUrl: string, drawn = false) => {
        const url = 'https://cdn.example/ink1-00000000-paper.webp';
        const [img] = page({
          ...PORTALS.two,
          course: {
            ...PORTALS.two.course,
            coverImageUrl,
            coverEngraving: drawn
              ? { paper: url, dark: url, inks: 'ink1' }
              : null,
          },
        }).all('#price img');
        return [
          img.getAttribute('width'),
          img.getAttribute('height'),
          img.getAttribute('style') ?? '',
        ];
      };
      const sized = 'https://cdn.example/c/covers/1600x900-0a1b2c3d/md.webp';
      const older = 'https://cdn.example/c/covers/0a1b2c3d/md.webp';
      expect(room(sized)).toEqual(['1600', '900', '']);
      expect(room(older)).toEqual([null, null, 'aspect-ratio: auto 16 / 9;']);
      expect(room(older, true)).toEqual(['960', '640', '']);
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
});
