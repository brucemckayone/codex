// @vitest-environment node

/**
 * Where a creator's own words stand on today's sales page, for the portal
 * maker (`data-word`, as on the drawn pages): somebody presses them and types.
 * It counts letters, so a marked element says that text and nothing else. What
 * cannot be said so cleanly here has no mark: words in our quotation marks, a
 * long text that stands twice (short, and whole behind Read more), and what
 * will be different, which has a word for screen readers beside it.
 *
 * And what stands where the price would be when nobody can begin.
 */
import { JSDOM } from 'jsdom';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { COPY } from '$lib/page-builder/kit/model/copy';
import { PORTALS } from '$lib/portals/sales/__fixtures__/portals';
import { type SalesInput, salesPageOf } from '$lib/portals/sales/chapters';
import { portalDocumentOf } from '$lib/portals/sales/document';
import { OFF_SALE } from '$lib/portals/sales/facts';

vi.mock('$app/environment', () => ({ browser: false, dev: true }));
vi.mock('$app/navigation', () => ({ afterNavigate: () => {}, goto: () => {} }));

const { default: PortalSalesPage } = await import('./PortalSalesPage.svelte');

const letters = (words: string | null | undefined) =>
  (words ?? '').replace(/\s+/g, '');

function pageOf(input: SalesInput) {
  const { chapters, lead } = salesPageOf(input);
  const { body } = render(PortalSalesPage, {
    props: {
      chapters,
      lead,
      world: 'water',
      cover: null,
      title: input.course.title,
      sellPreview: Promise.resolve(null),
      checkout: () => '/checkout',
      builder: null,
      backHref: '/',
    },
  });
  return new JSDOM(body).window.document;
}
const marksOf = (input: SalesInput) => [
  ...pageOf(input).querySelectorAll('[data-word]'),
];
const read = (marks: Element[]): [string, string][] =>
  marks.map((el) => [
    el.getAttribute('data-word') ?? '',
    letters(el.textContent),
  ]);

describe('the marks on today’s page', () => {
  it('stand on each text that is said by itself, and say it to the letter', () => {
    const { line, forYou, guide, voices, faq, stages } = portalDocumentOf(
      PORTALS.full
    );
    const wanted: [string, string | null | undefined][] = [
      ['line', line],
      ['forYou', forYou?.say],
      ['forYou', forYou?.more],
      ['guide.name', guide?.name],
      ['guide.role', guide?.role],
      ...voices.map(({ by, at }): [string, string] => [`voices.${at}.by`, by]),
      ...faq.flatMap(({ q, a, at }): [string, string][] => [
        [`faq.${at}.question`, q],
        [`faq.${at}.answer`, a],
      ]),
      ...stages.flatMap(({ name, gloss, about }, i) => [
        [`stages.${i}.name`, name] as [string, string],
        [`stages.${i}.gloss`, gloss] as [string, string | null],
        [`stages.${i}.about`, about] as [string, string | null],
      ]),
    ];
    const byKey = ([a]: [string, unknown], [b]: [string, unknown]) =>
      a < b ? -1 : +(a > b);
    expect(read(marksOf(PORTALS.full)).sort(byKey)).toEqual(
      wanted
        .map(([key, says]): [string, string] => [key, letters(says)])
        .sort(byKey)
    );
  });

  it('are the document’s own numbers, however many stages share a screen', () => {
    const { stages } = PORTALS.many;
    const names = read(marksOf(PORTALS.many)).filter(([key]) =>
      /^stages\.\d+\.name$/.test(key)
    );
    expect(names.map(([key]) => key)).toEqual(
      stages.map((_, i) => `stages.${i}.name`)
    );
  });

  it('number a voice and a question by what was given, empty ones counted', () => {
    const says = Object.fromEntries(read(marksOf(PORTALS.writing)));
    expect(says).toMatchObject({
      'voices.1.by': 'Walker1',
      'voices.3.by': 'Walker3',
      'voices.5.by': 'Amember',
      'voices.7.by': 'Another',
      'faq.1.question': letters('Do I need to have done this before?'),
      'faq.3.answer': letters('Yes, and then it is not.'),
    });
    expect(
      Object.keys(says).filter((key) => /^faq\.[02]|^voices\.[0246]/.test(key))
    ).toEqual([]);
  });

  it('are not on a long text that stands twice, its first sentences and the whole', () => {
    const marks = marksOf(PORTALS.long);
    const folded = [
      ...marks[0].ownerDocument.querySelectorAll('[data-ps-short]'),
    ];
    // Who it is for, what each stage is, and an answer.
    expect(folded.length).toBeGreaterThan(4);
    for (const short of folded) {
      expect(short.matches('[data-word]')).toBe(false);
      expect(short.nextElementSibling?.matches('[data-word]')).toBe(false);
    }
    const keys = marks.map((el) => el.getAttribute('data-word'));
    expect(keys).toContain('faq.0.question');
    expect(keys).not.toContain('faq.0.answer');
  });

  it('are not on words in our quotation marks', () => {
    const marks = marksOf(PORTALS.full);
    expect(marks.filter((el) => /[“”]/.test(el.textContent ?? ''))).toEqual([]);
  });

  it('name the field and say nothing of it', () => {
    for (const portal of [PORTALS.full, PORTALS.long, PORTALS.half])
      for (const [key] of read(marksOf(portal)))
        expect(key).toMatch(
          /^(line|forYou|guide\.(name|role)|voices\.\d+\.by|faq\.\d+\.(question|answer)|stages\.\d+\.(name|gloss|about))$/
        );
  });
});

describe('today’s page when nobody can begin', () => {
  const place = (input: SalesInput) => {
    const page = pageOf(input);
    return {
      said: [...page.querySelectorAll('[data-way=closed] p')].map((p) =>
        p.textContent?.trim()
      ),
      ways: page.querySelectorAll('[href^="/checkout"]').length,
      price: page.body.textContent?.includes('£'),
    };
  };

  it('says "yet" of one that was never on sale', () => {
    expect(place(PORTALS.closed)).toEqual({
      said: [COPY.cta.unavailableTitle, COPY.cta.unavailableBody],
      ways: 0,
      price: false,
    });
  });

  it('says of one that was that nobody new can join, and sells nothing', () => {
    expect(place(PORTALS.offSale)).toEqual({
      said: [OFF_SALE],
      ways: 0,
      price: false,
    });
  });
});
