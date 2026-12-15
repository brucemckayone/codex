import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tick } from 'svelte';
import { parse } from 'svelte/compiler';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { loadPlayerCore } from '$lib/components/player/load-core';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import type { JourneySalesContext, SellPreview } from '../../../render/types';
import { COPY } from '../../model/copy';
import { heroFacts } from '../../model/facts';
import {
  type ColourSchemeId,
  PAGE_STYLE_IDS,
  type PageStyleId,
  SECTION_LAYOUTS,
} from '../../model/ids';
import {
  headingRuns,
  isLongHeading,
  widestRun,
} from '../../model/long-heading';
import { type SampleOfferState, sampleContext } from '../../model/sample';
import type { BlockEdit, KitPage, ResolvedSection } from '../../model/types';
import PageRenderer from '../../PageRenderer.svelte';
import { type CssRule, componentRules, sheetRules } from '../testing';
import HeroBlock from './HeroBlock.svelte';

let app: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});

function section(
  layout: string,
  headingLevel: 1 | 2 = 1,
  scheme: ColourSchemeId = 'brand'
): ResolvedSection {
  return {
    id: 'hero-1',
    anchor: 'hero',
    type: 'hero',
    index: 0,
    layout,
    scheme,
    spacing: 'regular',
    headingLevel,
  };
}

async function render(
  props: Record<string, unknown>,
  options: {
    layout?: string;
    headingLevel?: 1 | 2;
    scheme?: ColourSchemeId;
    offer?: SampleOfferState;
    context?: JourneySalesContext;
    edit?: BlockEdit | null;
  } = {}
) {
  app = mount(HeroBlock, {
    target: document.body,
    props: {
      props,
      section: section(
        options.layout ?? 'statement',
        options.headingLevel,
        options.scheme
      ),
      context:
        options.context ??
        sampleContext({
          offer: options.offer ?? 'buy',
          media: { heroImageUrl: '/hero.jpg' },
        }),
      edit: options.edit ?? null,
    },
  });
  flushSync();
  // Let the streamed sell-preview resolve.
  await tick();
  await Promise.resolve();
  flushSync();
}

const links = () => [...document.body.querySelectorAll('a')];

/** A component's own style rules, by selector as written (comments and runs
 *  of space squashed); a selector that recurs (inside a container query) has
 *  its declarations merged. */
function cssRules(file: string): Map<string, Map<string, string>> {
  const source = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), file),
    'utf8'
  );
  const rules = new Map<string, Map<string, string>>();
  type Node = {
    type: string;
    property?: string;
    value?: string;
    prelude?: { start: number; end: number };
    block?: { children: Node[] } | null;
  };
  const squash = (s: string) =>
    s
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ')
      .trim();
  const visit = (nodes: Node[]) => {
    for (const node of nodes) {
      const children = node.block?.children ?? [];
      if (node.type === 'Rule' && node.prelude) {
        const selector = squash(
          source.slice(node.prelude.start, node.prelude.end)
        );
        const own = rules.get(selector) ?? new Map<string, string>();
        for (const d of children)
          if (d.type === 'Declaration')
            own.set(d.property ?? '', squash(d.value ?? ''));
        rules.set(selector, own);
      }
      visit(children);
    }
  };
  visit((parse(source, { modern: true }).css?.children ?? []) as Node[]);
  return rules;
}

describe('HeroBlock', () => {
  it.each(
    SECTION_LAYOUTS.hero
  )('renders the %s layout with one h1 and its call to action', async (layout) => {
    await render(
      { heading: 'Find your steady ground', body: 'Six calm weeks.' },
      { layout }
    );
    const h1s = document.body.querySelectorAll('h1');
    expect(h1s).toHaveLength(1);
    expect(h1s[0].textContent).toBe('Find your steady ground');
    expect(document.body.textContent).toContain('Six calm weeks.');
    expect(
      links().some(
        (a) => a.getAttribute('href') === '/journeys/steady-ground/checkout'
      )
    ).toBe(true);
  });

  it('draws a duplicate hero at h2, never a second h1', async () => {
    await render({ heading: 'Again' }, { headingLevel: 2 });
    expect(document.body.querySelector('h1')).toBeNull();
    expect(document.body.querySelector('h2')?.textContent).toBe('Again');
  });

  it('falls back to the course title — and borrows nothing else', async () => {
    await render({});
    const context = sampleContext();
    expect(document.body.querySelector('h1')?.textContent).toBe(
      context.course.title
    );
    // The course HAS a lede; an empty hero body must not show it.
    expect(document.body.textContent).not.toContain(
      String(context.course.lede)
    );
  });

  it('uses the creator label to buy', async () => {
    await render({
      heading: 'H',
      ctaLabel: 'Start the course',
      note: 'Start any time.',
    });
    const buy = links().find(
      (a) => a.textContent?.trim() === 'Start the course'
    );
    expect(buy?.getAttribute('href')).toBe('/journeys/steady-ground/checkout');
    expect(document.body.textContent).toContain('Start any time.');
  });

  it('says "Continue" to a member and drops the sales small print', async () => {
    await render(
      { heading: 'H', ctaLabel: 'Buy', note: 'Start any time.' },
      { offer: 'enrolled' }
    );
    const next = links().find(
      (a) => a.textContent?.trim() === COPY.cta.continue
    );
    expect(next?.getAttribute('href')).toBe(
      '/journeys/steady-ground/dashboard'
    );
    expect(document.body.textContent).not.toContain('Buy');
    expect(document.body.textContent).not.toContain('Start any time.');
  });

  it('says so when enrolment is closed, with no checkout link', async () => {
    await render({ heading: 'H', ctaLabel: 'Buy' }, { offer: 'unavailable' });
    expect(document.body.textContent).toContain(COPY.cta.unavailableTitle);
    expect(
      links().some((a) => a.getAttribute('href')?.includes('checkout'))
    ).toBe(false);
  });

  it('shows the hero image once the streamed media arrives, and none when asked not to', async () => {
    await render({ heading: 'H' }, { layout: 'split' });
    expect(document.body.querySelector('img')?.getAttribute('src')).toBe(
      '/hero.jpg'
    );
    unmount(app);
    await render({ heading: 'H', media: 'none' }, { layout: 'split' });
    expect(document.body.querySelector('img')).toBeNull();
  });

  it.each(
    SECTION_LAYOUTS.hero
  )('%s: an uploaded still is on first paint, before the streamed preview settles', async (layout) => {
    const context = {
      ...sampleContext({ course: { heroImageUrl: '/uploaded.jpg' } }),
      // A preview that never settles — only the synchronous still can paint.
      sellPreview: new Promise<never>(() => {}),
    };
    await render({ heading: 'H' }, { layout, context });
    expect(document.body.querySelector('img')?.getAttribute('src')).toBe(
      '/uploaded.jpg'
    );
  });

  describe('the creator image (contract A5)', () => {
    const CDN = 'https://cdn.test';
    const image = { key: 'landing-pages/p1/images/i1', alt: 'A lake at dawn' };
    const url = `${CDN}/${image.key}/lg.webp`;

    it.each(
      SECTION_LAYOUTS.hero
    )('%s: replaces the course still on first paint, with its description', async (layout) => {
      const context = {
        ...sampleContext({
          course: { heroImageUrl: '/uploaded.jpg' },
          mediaBaseUrl: CDN,
        }),
        sellPreview: new Promise<never>(() => {}),
      };
      await render({ heading: 'H', image }, { layout, context });
      const img = document.body.querySelector('img');
      expect(img?.getAttribute('src')).toBe(url);
      expect(img?.getAttribute('alt')).toBe(image.alt);
    });

    it('wins over the streamed still too, and is decorative when undescribed', async () => {
      await render(
        { heading: 'H', image: { key: image.key } },
        {
          layout: 'split',
          context: sampleContext({
            media: { heroImageUrl: '/hero.jpg' },
            mediaBaseUrl: CDN,
          }),
        }
      );
      const img = document.body.querySelector('img');
      expect(img?.getAttribute('src')).toBe(url);
      expect(img?.getAttribute('alt')).toBe('');
    });

    it('leaves a chosen clip playing, and shows nothing when asked for no image', async () => {
      const context = sampleContext({
        media: { heroClip: { playlistUrl: '/clip.m3u8' } },
        mediaBaseUrl: CDN,
      });
      await render(
        { heading: 'H', image, media: 'video' },
        { layout: 'split', context }
      );
      expect(document.body.textContent).toContain(COPY.hero.watch);
      unmount(app);
      await render(
        { heading: 'H', image, media: 'none' },
        { layout: 'split', context }
      );
      expect(document.body.querySelector('img, video')).toBeNull();
    });

    // Codex-0hkkt: a hero press only ever plays the 30 s preview (InlineFilm
    // is given no film to ask for in full), so its default says so.
    it('says "Play the preview" by default, and the creator\'s own label when set', async () => {
      const context = sampleContext({
        media: { heroClip: { playlistUrl: '/clip.m3u8' } },
        mediaBaseUrl: CDN,
      });
      await render(
        { heading: 'H', image, media: 'video' },
        { layout: 'split', context }
      );
      expect(document.body.textContent).toContain('Play the preview');
      expect(document.body.textContent).not.toContain('Watch the film');
      unmount(app);
      await render(
        { heading: 'H', image, media: 'video', watchLabel: 'See the opening' },
        { layout: 'split', context }
      );
      expect(document.body.textContent).toContain('See the opening');
    });

    // Codex-61zsk.13: one 800px image across a cover band upscales. The
    // centred hero's frame is the reading measure (Codex-61zsk.73).
    const DRAWN_AT: Record<string, string> = {
      statement: '100vw',
      split: '(min-width: 50rem) 50vw, 100vw',
      cover: '100vw',
      centered: '(min-width: 50rem) 56rem, 100vw',
      poster: '(min-width: 56rem) 46vw, 100vw',
    };

    it.each(
      SECTION_LAYOUTS.hero
    )('%s: offers every size it has, at the width it is drawn', async (layout) => {
      const context = {
        ...sampleContext({
          course: { heroImageUrl: '/uploaded.jpg' },
          mediaBaseUrl: CDN,
        }),
        sellPreview: new Promise<never>(() => {}),
      };
      await render(
        { heading: 'H', image: { ...image, w: 2400, h: 1600 } },
        { layout, context }
      );
      const img = document.body.querySelector('img');
      expect(img?.getAttribute('srcset')).toBe(
        ['sm.webp 200w', 'md.webp 400w', 'lg.webp 800w', 'xl.webp 1600w']
          .map((size) => `${CDN}/${image.key}/${size}`)
          .join(', ')
      );
      expect(DRAWN_AT[layout], layout).toBeDefined();
      expect(img?.getAttribute('sizes')).toBe(DRAWN_AT[layout]);
      // Safari before 26.4 reads a `sizes` with a math function as 100vw.
      expect(img?.getAttribute('sizes')).not.toMatch(/\b(min|max|clamp)\(/);
    });

    it('offers no xl for an image uploaded before there was one', async () => {
      await render(
        { heading: 'H', image },
        {
          layout: 'cover',
          context: sampleContext({ mediaBaseUrl: CDN }),
        }
      );
      expect(document.body.querySelector('img')?.getAttribute('srcset')).toBe(
        ['sm.webp 200w', 'md.webp 400w', 'lg.webp 800w']
          .map((size) => `${CDN}/${image.key}/${size}`)
          .join(', ')
      );
    });

    it('offers the three sizes a journey still has, not its one large file (Codex-61zsk.66)', async () => {
      const still = `${CDN}/courses/c1/hero/lg.webp`;
      await render(
        { heading: 'H' },
        {
          layout: 'cover',
          context: sampleContext({
            media: { heroImageUrl: still },
            mediaBaseUrl: CDN,
          }),
        }
      );
      const img = document.body.querySelector('img');
      expect(img?.getAttribute('src')).toBe(still);
      expect(img?.getAttribute('srcset')).toBe(
        ['sm.webp 200w', 'md.webp 400w', 'lg.webp 800w']
          .map((size) => `${CDN}/courses/c1/hero/${size}`)
          .join(', ')
      );
      expect(img?.getAttribute('sizes')).toBe('100vw');
    });

    it('offers no sizes for a still whose URL names none', async () => {
      await render(
        { heading: 'H' },
        {
          layout: 'cover',
          context: sampleContext({
            media: { heroImageUrl: '/hero.jpg' },
            mediaBaseUrl: CDN,
          }),
        }
      );
      const img = document.body.querySelector('img');
      expect(img?.getAttribute('src')).toBe('/hero.jpg');
      expect(img?.hasAttribute('srcset')).toBe(false);
    });

    it('without a CDN base, keeps the course still and builds no broken URL', async () => {
      await render(
        { heading: 'H', image },
        {
          layout: 'split',
          context: sampleContext({ media: { heroImageUrl: '/hero.jpg' } }),
        }
      );
      const srcs = [...document.body.querySelectorAll('img')].map((img) =>
        img.getAttribute('src')
      );
      expect(srcs).toEqual(['/hero.jpg']);
    });
  });

  it('carries editing attributes only on the canvas', async () => {
    await render({ heading: 'Find your steady ground' });
    expect(document.body.querySelector('[contenteditable]')).toBeNull();
    unmount(app);

    const edits: [string, string][] = [];
    await render(
      { heading: 'Find your steady ground' },
      { edit: { commit: (key, value) => edits.push([key, value]) } }
    );
    const h1 = document.body.querySelector('h1');
    expect(h1?.getAttribute('contenteditable')).toBe('true');
    expect(h1?.getAttribute('aria-label')).toBe('Hero — Headline');
    h1!.textContent = 'New headline';
    h1!.dispatchEvent(new Event('input', { bubbles: true }));
    expect(edits).toEqual([['heading', 'New headline']]);
  });

  describe('a medium or long headline (Codex-61zsk.23, .30, .34)', () => {
    const LONG =
      'Twenty quiet minutes every morning, for six weeks, until calm is simply how you begin';
    const MEDIUM = 'Twenty minutes a morning, for a calmer and steadier you';
    const headline = () => document.body.querySelector('.hero__headline');
    const marks = () =>
      ['data-medium', 'data-long'].filter((a) => headline()?.hasAttribute(a));
    // The element each layout sets its display scale on: a Style steps a
    // headline down with `<parent>:has(> .hero__headline[data-medium])` (or
    // `[data-long]`), so the poster's picture — which drops by one headline
    // line — steps with it. Its continuous scale is computed there too, from
    // `--lp-heading-chars`, so that must be set on the parent or above it.
    const PARENT: Record<string, string> = {
      statement: 'hero-statement',
      split: 'hero-split__copy',
      cover: 'hero-cover__copy',
      centered: 'hero-centered',
      poster: 'hero-poster',
    };

    it.each(
      SECTION_LAYOUTS.hero
    )('%s: marks a medium or a long headline for its Style to step down, and never a short one', async (layout) => {
      await render({ heading: LONG }, { layout });
      expect(marks()).toEqual(['data-long']);
      expect(
        headline()?.parentElement?.classList.contains(PARENT[layout])
      ).toBe(true);
      unmount(app);
      await render({ heading: MEDIUM }, { layout });
      expect(marks()).toEqual(['data-medium']);
      unmount(app);
      await render({ heading: 'Find your steady ground' }, { layout });
      expect(marks()).toEqual([]);
    });

    it('draws its lines on the headline it draws: medium past 24, long past 64 as the problem statement does', async () => {
      const tiers = [
        [24, []],
        [25, ['data-medium']],
        [64, ['data-medium']],
        [65, ['data-long']],
      ] as const;
      for (const [chars, expected] of tiers) {
        const heading = 'x'.repeat(chars);
        await render({ heading });
        expect(marks(), `${chars} characters`).toEqual(expected);
        expect(headline()?.hasAttribute('data-long')).toBe(
          isLongHeading(heading)
        );
        unmount(app);
      }
      // Left empty, the headline is the course title, and that is measured.
      await render(
        {},
        { context: sampleContext({ course: { title: MEDIUM } }) }
      );
      expect(document.body.querySelector('h1')?.textContent).toBe(MEDIUM);
      expect(marks()).toEqual(['data-medium']);
      unmount(app);
      await render({}, { context: sampleContext({ course: { title: LONG } }) });
      expect(marks()).toEqual(['data-long']);
    });

    // The nearest `--lp-heading-chars` at or above an element: the value a
    // rule on that element computes with.
    const charsAt = (element: Element | null | undefined) => {
      for (let node = element; node; node = node.parentElement) {
        const value =
          node instanceof HTMLElement
            ? node.style.getPropertyValue('--lp-heading-chars')
            : '';
        if (value) return value;
      }
      return null;
    };

    // Where each layout carries it: on its own root, and nowhere else. The
    // poster's root is HeroPoster's, which takes it as a prop (Codex-61zsk.36).
    const ROOT: Record<string, string> = {
      statement: 'hero-statement',
      split: 'hero-split',
      cover: 'hero-cover__copy',
      centered: 'hero-centered',
      poster: 'hero-poster',
    };

    it.each(
      SECTION_LAYOUTS.hero
    )('%s: gives its scaled parent the drawn headline’s length, character by character', async (layout) => {
      for (const heading of ['Find your steady ground', MEDIUM, LONG]) {
        if (app) unmount(app);
        await render({ heading }, { layout });
        const parent = headline()?.parentElement;
        expect(parent?.classList.contains(PARENT[layout])).toBe(true);
        expect(charsAt(parent), `${heading.length} characters`).toBe(
          String(heading.length)
        );
        const carriers = [
          ...document.body.querySelectorAll<HTMLElement>('*'),
        ].filter((node) => node.style.getPropertyValue('--lp-heading-chars'));
        expect(carriers).toHaveLength(1);
        expect(carriers[0].classList.contains(ROOT[layout])).toBe(true);
      }
    });

    it('poster: gives the poster how wide its headline’s words are, which sets how large it can be beside the picture (Codex-61zsk.33)', async () => {
      for (const heading of [
        'Your mornings, calmer',
        'Self-compassion for the long haul',
        LONG,
      ]) {
        if (app) unmount(app);
        await render({ heading }, { layout: 'poster' });
        const { first, widest } = headingRuns(heading);
        const expected: Record<string, number> = {
          '--lp-heading-first-caps': first.caps,
          '--lp-heading-first-text': first.text,
          '--lp-heading-first-chars': first.chars,
          '--lp-heading-widest-caps': widest.caps,
          '--lp-heading-widest-text': widest.text,
          '--lp-heading-widest-chars': widest.chars,
        };
        for (const [name, value] of Object.entries(expected)) {
          const carriers = [
            ...document.body.querySelectorAll<HTMLElement>('*'),
          ].filter((node) => node.style.getPropertyValue(name));
          expect(carriers, name).toHaveLength(1);
          expect(carriers[0].classList.contains('hero-poster'), name).toBe(
            true
          );
          expect(
            carriers[0].style.getPropertyValue(name),
            `${heading}: ${name}`
          ).toBe(String(value));
        }
        expect(widest.text, heading).toBeGreaterThan(0);
      }
    });

    // Narrower than its layouts size it, the headline is fitted to its column
    // by its widest run, as every heading is: unweighed, Bold's and Poster's
    // display drew "Transformation" off a phone's screen (03 X74). Where it is
    // wide, HeroBlock holds it (heading-fit.test.ts counts the hold).
    it.each(
      SECTION_LAYOUTS.hero
    )('%s: weighs its headline’s widest run on the headline itself', async (layout) => {
      for (const heading of ['Transformation and the calm sea', LONG]) {
        if (app) unmount(app);
        await render({ heading }, { layout });
        const h1 = document.body.querySelector<HTMLElement>('h1.lp-heading');
        const run = widestRun(heading);
        expect(
          [
            h1?.style.getPropertyValue('--lp-heading-run-text'),
            h1?.style.getPropertyValue('--lp-heading-run-caps'),
            h1?.style.getPropertyValue('--lp-heading-run-chars'),
          ],
          heading
        ).toEqual([String(run.text), String(run.caps), String(run.chars)]);
        expect(run.text, heading).toBeGreaterThan(0);
      }
    });

    it('counts the course title when the headline is left empty', async () => {
      for (const title of [MEDIUM, LONG]) {
        if (app) unmount(app);
        await render({}, { context: sampleContext({ course: { title } }) });
        expect(document.body.querySelector('h1')?.textContent).toBe(title);
        expect(charsAt(headline()?.parentElement)).toBe(String(title.length));
      }
    });
  });

  describe('the split buttons in a narrow column (Codex-61zsk.24)', () => {
    type Node = {
      type: string;
      name?: string;
      prelude?: string | { start: number; end: number };
      property?: string;
      value?: string;
      block?: { children: Node[] } | null;
    };
    const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

    /** Each rule of HeroBlock's <style>, with the container query it sits in. */
    function rules() {
      const source = readFileSync(
        join(dirname(fileURLToPath(import.meta.url)), 'HeroBlock.svelte'),
        'utf8'
      );
      const found: {
        query: string;
        selector: string;
        decls: Record<string, string>;
      }[] = [];
      const visit = (nodes: Node[], query: string) => {
        for (const node of nodes) {
          if (node.type === 'Atrule')
            visit(
              node.block?.children ?? [],
              node.name === 'container' ? squash(String(node.prelude)) : query
            );
          else if (node.type === 'Rule' && typeof node.prelude === 'object') {
            const decls: Record<string, string> = {};
            for (const d of node.block?.children ?? [])
              if (d.type === 'Declaration')
                decls[d.property ?? ''] = squash(d.value ?? '');
            found.push({
              query,
              selector: squash(
                source.slice(node.prelude.start, node.prelude.end)
              ),
              decls,
            });
          }
        }
      };
      visit(
        (parse(source, { modern: true }).css?.children ?? []) as Node[],
        ''
      );
      return found;
    }

    it('sets its buttons where the rule reaches them: in the words column, each with its variant', async () => {
      await render(
        {
          heading: 'H',
          secondaryLabel: 'See what is inside',
          secondaryHref: '#curriculum',
        },
        { layout: 'split' }
      );
      const row = document.body.querySelector(
        '.hero-split__copy .lp-actions__row'
      );
      expect(
        [...(row?.children ?? [])].map((b) => [
          b.classList.contains('lp-button'),
          b.getAttribute('data-variant'),
        ])
      ).toEqual([
        [true, 'primary'],
        [true, 'secondary'],
      ]);
    });

    it('keeps the phone rule from the width the layout splits at: share the row or take full rows, a link keeps its width', () => {
      const all = rules();
      const split = all.find(
        (r) => r.selector === '.hero-split' && r.decls['grid-template-columns']
      );
      const row = all.find(
        (r) => r.selector === '.hero-split__copy :global(.lp-actions__row)'
      );
      const range = row?.query.match(
        /^\((\d+(?:\.\d+)?)rem <= width < (\d+(?:\.\d+)?)rem\)$/
      );
      expect(split?.query).toMatch(/^\(min-width: \d+(?:\.\d+)?rem\)$/);
      expect(range, `no narrow-column rule: ${row?.query}`).not.toBeNull();
      // It starts where the words get a column of their own, and ends later.
      expect(`(min-width: ${range![1]}rem)`).toBe(split!.query);
      expect(Number(range![2])).toBeGreaterThan(Number(range![1]));
      const inRange = (selector: string) =>
        all.find((r) => r.query === row!.query && r.selector === selector)
          ?.decls;
      expect(row?.decls['justify-self']).toBe('stretch');
      expect(
        inRange('.hero-split__copy :global(.lp-actions__row > .lp-button)')
          ?.flex
      ).toBe('1 1 auto');
      expect(
        inRange(
          ".hero-split__copy :global(.lp-actions__row > .lp-button[data-variant='quiet']), :global(.lp[data-lp-style='bold']) .hero-split__copy :global(.lp-actions__row > .lp-button[data-variant='secondary'])"
        )?.flex
      ).toBe('0 0 auto');
    });
  });

  /** A preview the test settles by hand. */
  function deferred() {
    let settle: (value: SellPreview | null) => void = () => {};
    const promise = new Promise<SellPreview | null>((resolve) => {
      settle = resolve;
    });
    return { promise, settle };
  }

  const noMedia = () => ({
    ...sampleContext({ course: { heroImageUrl: null } }),
    sellPreview: Promise.resolve(null),
  });

  // Codex-61zsk.40: the awaited course view says a hero video is attached, so
  // the public page frames the hero from the first paint. When the video
  // arrives it lands in that frame, and nothing above the fold moves.
  describe('with a hero video attached and still on its way', () => {
    const attached = (
      sellPreview: Promise<SellPreview | null>,
      hero = true
    ): JourneySalesContext => ({
      ...sampleContext({
        course: {
          heroImageUrl: null,
          filmsAttached: { intro: false, reel: false, hero },
        },
      }),
      sellPreview,
    });
    const arrived: SellPreview = {
      intro: null,
      reel: null,
      heroImageUrl: '/hero-poster.jpg',
      heroClip: {
        playlistUrl: '/hero.m3u8',
        posterUrl: '/hero-poster.jpg',
        durationSeconds: 30,
      },
      guidePortraitUrl: null,
    };
    async function land(
      settle: (v: SellPreview | null) => void,
      v: SellPreview | null
    ) {
      settle(v);
      await tick();
      await Promise.resolve();
      flushSync();
    }

    it('split is framed at first paint, and the video lands in that frame', async () => {
      const { promise, settle } = deferred();
      await render(
        { heading: 'H' },
        { layout: 'split', context: attached(promise) }
      );
      const media = document.body.querySelector('.hero-split__media');
      const headline = document.body.querySelector('h1');
      expect(
        media?.querySelector('.lp-media')?.hasAttribute('data-pending')
      ).toBe(true);
      await land(settle, arrived);
      expect(document.body.querySelector('.hero-split__media')).toBe(media);
      expect(document.body.querySelector('h1')).toBe(headline);
      expect(media?.textContent).toContain(COPY.hero.watch);
    });

    it('centered holds the picture’s slot at first paint', async () => {
      const { promise } = deferred();
      await render(
        { heading: 'H' },
        { layout: 'centered', context: attached(promise) }
      );
      expect(
        document.body.querySelector('.hero-centered__media .lp-media')
      ).not.toBeNull();
    });

    it('the statement holds the picture’s slot under its words at first paint', async () => {
      const { promise } = deferred();
      await render(
        { heading: 'H' },
        { layout: 'statement', context: attached(promise) }
      );
      expect(
        document.body.querySelector('.hero-statement__media .lp-media')
      ).not.toBeNull();
    });

    it('the poster sets its words round the picture’s place at first paint', async () => {
      const { promise } = deferred();
      await render(
        { heading: 'H' },
        { layout: 'poster', context: attached(promise) }
      );
      const poster = document.body.querySelector('.hero-poster');
      expect(poster?.hasAttribute('data-pictured')).toBe(true);
      expect(poster?.querySelector('.hero-poster__media')).not.toBeNull();
    });

    it('a cover on a Moving background takes its band at first paint', async () => {
      const { promise } = deferred();
      await render(
        { heading: 'H' },
        { layout: 'cover', scheme: 'atmosphere', context: attached(promise) }
      );
      expect(document.body.querySelector('.hero-cover__media')).not.toBeNull();
    });

    // The cover's play button sits in the words' column, which ends at its
    // foot (`align-content: end`): drawn only once the video landed, it lifted
    // the words at 1440 and made the band 107px taller at 390 (CLS 0.127).
    it('a cover holds its play button’s place at first paint, and the button lands in that box', async () => {
      const { promise, settle } = deferred();
      await render(
        { heading: 'H' },
        { layout: 'cover', context: attached(promise) }
      );
      const held = document.body.querySelector<HTMLElement>(
        '.hero-cover__copy > .hero-cover__watch'
      );
      expect(held?.hasAttribute('data-held')).toBe(true);
      // Svelte sets `inert` as the property, which a browser reflects.
      expect(held?.inert).toBe(true);
      expect(held?.textContent).toContain(COPY.hero.watch);
      await land(settle, arrived);
      const live =
        document.body.querySelector<HTMLElement>('.hero-cover__watch');
      expect(live).toBe(held);
      expect(live?.hasAttribute('data-held')).toBe(false);
      expect(live?.inert).toBe(false);
    });

    it('a cover whose video fails to resolve keeps no place for a play button', async () => {
      const { promise, settle } = deferred();
      await render(
        { heading: 'H' },
        { layout: 'cover', context: attached(promise) }
      );
      await land(settle, null);
      expect(document.body.querySelector('.hero-cover__watch')).toBeNull();
    });

    it('a cover with no hero video attached holds no play button', async () => {
      const { promise } = deferred();
      await render(
        { heading: 'H' },
        { layout: 'cover', context: attached(promise, false) }
      );
      expect(document.body.querySelector('.hero-cover__watch')).toBeNull();
    });

    it('a held play button is its place only: hidden, not yet the button', () => {
      expect(
        cssRules('HeroBlock.svelte')
          .get('.hero-cover__watch[data-held]')
          ?.get('visibility')
      ).toBe('hidden');
    });

    it('a video that fails to resolve leaves the words alone', async () => {
      const { promise, settle } = deferred();
      await render(
        { heading: 'H' },
        { layout: 'split', context: attached(promise) }
      );
      await land(settle, null);
      expect(document.body.querySelector('.hero-split')).toBeNull();
      expect(
        document.body.querySelector('.hero-statement h1')?.textContent
      ).toBe('H');
    });

    it('with no hero video attached, split is its words alone from the first paint', async () => {
      const { promise } = deferred();
      await render(
        { heading: 'H' },
        { layout: 'split', context: attached(promise, false) }
      );
      expect(document.body.querySelector('.hero-split')).toBeNull();
      expect(document.body.querySelector('.lp-media')).toBeNull();
    });

    it('a hero set to show no media is never framed for it', async () => {
      const { promise } = deferred();
      await render(
        { heading: 'H', media: 'none' },
        { layout: 'split', context: attached(promise) }
      );
      expect(document.body.querySelector('.hero-split')).toBeNull();
    });
  });

  describe('cover on a Moving background (03 §5.1, X10)', () => {
    it('with nothing to show, leaves the band to the section: no paint, no glow, no media colours', async () => {
      await render(
        { heading: 'H' },
        { layout: 'cover', scheme: 'atmosphere', context: noMedia() }
      );
      expect(document.body.querySelector('h1')?.textContent).toBe('H');
      expect(document.body.querySelector('.lp-bleed')).toBeNull();
      expect(document.body.querySelector('[data-lp-on-media]')).toBeNull();
      expect(document.body.querySelector('.lp-atmos')).toBeNull();
    });

    it('with an image, bleeds only the image; the words keep the column on the media colours', async () => {
      await render({ heading: 'H' }, { layout: 'cover', scheme: 'atmosphere' });
      const bleeding = [...document.body.querySelectorAll('.lp-bleed')];
      expect(bleeding).toHaveLength(1);
      expect(bleeding[0].classList.contains('hero-cover__media')).toBe(true);
      expect(bleeding[0].querySelector('img')?.getAttribute('src')).toBe(
        '/hero.jpg'
      );
      expect(bleeding[0].querySelector('h1')).toBeNull();
      const copy = document.body.querySelector('.hero-cover__copy');
      expect(copy?.hasAttribute('data-lp-on-media')).toBe(true);
      expect(copy?.querySelector('h1')).not.toBeNull();
    });

    it('on any other colour, draws its own glow when it has no image', async () => {
      await render({ heading: 'H' }, { layout: 'cover', context: noMedia() });
      const media = document.body.querySelector('.hero-cover__media');
      expect(media?.classList.contains('lp-bleed')).toBe(true);
      expect(media?.querySelector('.lp-atmos')).not.toBeNull();
      expect(
        document.body
          .querySelector('.hero-cover__copy')
          ?.hasAttribute('data-lp-on-media')
      ).toBe(true);
    });

    it('keeps the same headline when the streamed clip arrives, and adds the play button', async () => {
      const { promise, settle } = deferred();
      await render(
        { heading: 'H' },
        {
          layout: 'cover',
          scheme: 'atmosphere',
          context: {
            ...sampleContext({ course: { heroImageUrl: null } }),
            sellPreview: promise,
          },
        }
      );
      const before = document.body.querySelector('h1');
      expect(document.body.querySelector('[data-lp-on-media]')).toBeNull();
      settle({
        intro: null,
        reel: null,
        heroImageUrl: null,
        heroClip: { playlistUrl: '/clip.m3u8' },
        guidePortraitUrl: null,
      });
      await tick();
      await Promise.resolve();
      flushSync();
      expect(document.body.querySelector('h1')).toBe(before);
      expect(document.body.textContent).toContain(COPY.hero.watch);
      expect(
        document.body
          .querySelector('.hero-cover__copy')
          ?.hasAttribute('data-lp-on-media')
      ).toBe(true);
    });
  });

  describe('poster', () => {
    it('sets the words round the picture, which paints first and never bleeds the words', async () => {
      await render({ heading: 'H', body: 'B' }, { layout: 'poster' });
      const poster = document.body.querySelector('.hero-poster');
      expect(poster?.hasAttribute('data-pictured')).toBe(true);
      // The picture comes first, so the words can wrap round it.
      expect(
        poster?.firstElementChild?.classList.contains('hero-poster__media')
      ).toBe(true);
      const img = poster?.querySelector('img');
      expect(img?.getAttribute('src')).toBe('/hero.jpg');
      expect(img?.getAttribute('loading')).toBe('eager');
      expect(img?.getAttribute('fetchpriority')).toBe('high');
      expect(document.body.querySelector('.lp-bleed')).toBeNull();
    });

    it('takes the hero entrance and its reveal on two boxes, never one', async () => {
      await render({ heading: 'H' }, { layout: 'poster' });
      const outer = document.body.querySelector('.hero-poster__media');
      const inner = document.body.querySelector('[data-lp-reveal]');
      expect(outer?.classList.contains('hero__enter-m')).toBe(true);
      expect(outer?.hasAttribute('data-lp-reveal')).toBe(false);
      expect(inner?.getAttribute('data-lp-reveal')).toBe('wipe');
      expect(inner?.parentElement).toBe(outer);
      expect(inner?.classList.contains('hero__enter-m')).toBe(false);
    });

    it('is a type-only poster when the creator chooses No image', async () => {
      await render({ heading: 'H', media: 'none' }, { layout: 'poster' });
      const poster = document.body.querySelector('.hero-poster');
      expect(poster?.hasAttribute('data-pictured')).toBe(false);
      expect(poster?.querySelector('.hero-poster__media, img')).toBeNull();
      expect(poster?.querySelector('h1')?.textContent).toBe('H');
    });

    const clipOnly: SellPreview = {
      intro: null,
      reel: null,
      heroImageUrl: null,
      heroClip: { playlistUrl: '/clip.m3u8' },
      guidePortraitUrl: null,
    };

    it('on the canvas, with no still known as it draws, holds the picture’s place, and the streamed clip lands in it', async () => {
      const { promise, settle } = deferred();
      await render(
        { heading: 'H' },
        {
          layout: 'poster',
          context: {
            ...sampleContext({ course: { heroImageUrl: null } }),
            sellPreview: promise,
          },
          edit: { commit: () => {} },
        }
      );
      const poster = document.body.querySelector('.hero-poster');
      // Before the stream settles: already set round the picture, the plate
      // in its place, so the caret never loses its words.
      expect(poster?.hasAttribute('data-pictured')).toBe(true);
      const box = poster?.querySelector('.hero-poster__media');
      const headline = poster?.querySelector('h1');
      expect(box?.querySelector('.lp-media__plate')).not.toBeNull();
      settle(clipOnly);
      await tick();
      await Promise.resolve();
      flushSync();
      // The clip lands in that same box; the words were never re-set.
      expect(poster?.querySelector('.hero-poster__media')).toBe(box);
      expect(poster?.querySelector('h1')).toBe(headline);
      expect(box?.querySelector('.lp-media__plate')).toBeNull();
      expect(box?.textContent).toContain(COPY.hero.watch);
    });

    it('on the public page, is its words alone until a picture arrives, then sets them round it without re-setting them', async () => {
      const { promise, settle } = deferred();
      await render(
        { heading: 'H' },
        {
          layout: 'poster',
          context: {
            ...sampleContext({ course: { heroImageUrl: null } }),
            sellPreview: promise,
          },
        }
      );
      const poster = document.body.querySelector('.hero-poster');
      // The server's HTML is this: no picture known, so no plate for it.
      expect(poster?.hasAttribute('data-pictured')).toBe(false);
      expect(poster?.querySelector('.hero-poster__media')).toBeNull();
      const headline = poster?.querySelector('h1');
      settle(clipOnly);
      await tick();
      await Promise.resolve();
      flushSync();
      expect(poster?.hasAttribute('data-pictured')).toBe(true);
      expect(poster?.querySelector('h1')).toBe(headline);
      expect(poster?.querySelector('.lp-media__plate')).toBeNull();
      expect(poster?.textContent).toContain(COPY.hero.watch);
    });

    it('settled with no media at all, is a type-only poster in public and keeps the plate on the canvas', async () => {
      await render({ heading: 'H' }, { layout: 'poster', context: noMedia() });
      const poster = () => document.body.querySelector('.hero-poster');
      expect(poster()?.hasAttribute('data-pictured')).toBe(false);
      expect(poster()?.querySelector('.lp-media')).toBeNull();
      unmount(app);
      await render(
        { heading: 'H' },
        { layout: 'poster', context: noMedia(), edit: { commit: () => {} } }
      );
      expect(poster()?.hasAttribute('data-pictured')).toBe(true);
      const media = poster()?.querySelector('.hero-poster__media .lp-media');
      expect(media?.hasAttribute('data-empty')).toBe(true);
      expect(media?.querySelector('.lp-media__plate')).not.toBeNull();
      expect(poster()?.querySelector('img, video')).toBeNull();
    });

    it('gives that plate a sheet of its own — the panel tinted with the brand and lifted toward its ink — computed a step up (no cycle)', () => {
      // On a band the plate's panel is the page's ground, and this picture
      // runs off the band's foot into the next section's ground: untinted, it
      // had no edge. Redeclaring `--lp-panel` from itself on one element
      // would be a cycle, voiding the plate's whole background.
      const rules = cssRules('HeroPoster.svelte');
      expect(rules.get('.hero-poster__reveal')?.get('--_plate')).toBe(
        'color-mix( in oklab, color-mix(in oklab, var(--lp-panel), var(--lp-brand) var(--lp-tint-panel)), var(--lp-panel-ink) 5% )'
      );
      expect([
        ...(rules.get('.hero-poster__reveal :global(.lp-media[data-empty])') ??
          []),
      ]).toEqual([['--lp-panel', 'var(--_plate)']]);
    });

    it('plays a clip silently in the picture, with the play button over it', async () => {
      await render(
        { heading: 'H' },
        {
          layout: 'poster',
          context: sampleContext({
            media: { heroClip: { playlistUrl: '/clip.m3u8' } },
          }),
        }
      );
      expect(
        document.body.querySelector('.hero-poster__media')?.textContent
      ).toContain(COPY.hero.watch);
    });
  });

  // Codex-61zsk.37 (C1): Tending the Grief's live first screen was a 1024×448
  // plate. With no picture, the public page draws the hero's words alone; the
  // plate stands in only where the page is looked at.
  describe('with no picture', () => {
    const FRAMED = ['split', 'centered', 'poster'] as const;

    it.each(
      FRAMED
    )('%s: the public page draws the words alone — no frame, no plate', async (layout) => {
      await render(
        { heading: 'H', body: 'Six calm weeks.' },
        { layout, context: noMedia() }
      );
      expect(document.body.querySelector('h1')?.textContent).toBe('H');
      expect(document.body.textContent).toContain('Six calm weeks.');
      expect(document.body.querySelector('.lp-media')).toBeNull();
    });

    it('split re-composes as the statement does, the words across the band', async () => {
      await render({ heading: 'H' }, { layout: 'split', context: noMedia() });
      expect(document.body.querySelector('.hero-split')).toBeNull();
      expect(
        document.body.querySelector('.hero-statement h1')?.textContent
      ).toBe('H');
    });

    it.each(
      FRAMED
    )('%s: the canvas keeps the plate in the picture’s place', async (layout) => {
      await render(
        { heading: 'H' },
        { layout, context: noMedia(), edit: { commit: () => {} } }
      );
      expect(document.body.querySelector('.lp-media__plate')).not.toBeNull();
    });

    it.each(
      FRAMED
    )('%s: a still thumbnail keeps the plate too; the public page beside it has none', async (layout) => {
      const page: KitPage = {
        design: { style: 'bold' },
        sections: [
          {
            id: 'hero-1',
            type: 'hero',
            enabled: true,
            variant: layout,
            props: { heading: 'H' },
          },
        ],
      };
      const draw = async (still: boolean) => {
        app = mount(PageRenderer, {
          target: document.body,
          props: { page, context: noMedia(), still, sticky: false },
        });
        flushSync();
        await tick();
        await Promise.resolve();
        flushSync();
        const plates =
          document.body.querySelectorAll('.lp-media__plate').length;
        unmount(app);
        app = null;
        return plates;
      };
      expect(await draw(true)).toBe(1);
      expect(await draw(false)).toBe(0);
    });
  });

  // Owner P1, P2: in a frame the film plays there, the ambient loop resting
  // under the player until it ends; the cover has no frame (its film is the
  // band), so its button opens the theatre.
  describe('its film', () => {
    const FILMED: Partial<SellPreview> = {
      heroImageUrl: '/hero.jpg',
      heroClip: { playlistUrl: '/clip.m3u8', posterUrl: '/hero.jpg' },
    };
    const watch = () =>
      [...document.body.querySelectorAll('button')].find(
        (button) => button.textContent?.trim() === COPY.hero.watch
      );

    // Fetched ahead, as the page's first sight of the button does.
    beforeAll(async () => {
      await loadPlayerCore();
    });

    beforeEach(() => {
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it.each([
      ['statement', '.hero-statement__media'],
      ['split', '.hero-split__media'],
      ['centered', '.hero-centered__media'],
      ['poster', '.hero-poster__reveal'],
    ])('%s: plays in its picture, the ambient loop resting under the player', async (layout, frame) => {
      await render(
        { heading: 'H' },
        { layout, context: sampleContext({ media: FILMED }) }
      );
      const box = document.body.querySelector(frame);
      expect(box?.querySelector('.lp-media video')).not.toBeNull();
      watch()?.click();
      expect(box?.querySelector(':scope > .lp-film video')).not.toBeNull();
      expect(box?.querySelector('.lp-media video')).toBeNull();
      expect(box?.querySelector('.lp-media img')?.getAttribute('src')).toBe(
        '/hero.jpg'
      );
      expect(document.body.querySelector('[role="dialog"]')).toBeNull();
      box?.querySelector('.lp-film video')?.dispatchEvent(new Event('ended'));
      flushSync();
      expect(box?.querySelector('.lp-film')).toBeNull();
      expect(box?.querySelector('.lp-media video')).not.toBeNull();
    });

    it('cover: its button opens the theatre, and closing it gives the button back its focus', async () => {
      await render(
        { heading: 'H' },
        { layout: 'cover', context: sampleContext({ media: FILMED }) }
      );
      watch()?.click();
      const dialog = document.body.querySelector('[role="dialog"]');
      expect(dialog?.querySelector('.player video')).not.toBeNull();
      expect(document.body.querySelector('.lp-film')).toBeNull();
      dialog?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
      );
      flushSync();
      expect(document.body.querySelector('[role="dialog"]')).toBeNull();
      expect(document.activeElement).toBe(watch());
    });

    it.each(
      SECTION_LAYOUTS.hero
    )('%s: the canvas draws the button and plays nothing', async (layout) => {
      await render(
        { heading: 'H' },
        {
          layout,
          context: sampleContext({ media: FILMED }),
          edit: { commit: () => {} },
        }
      );
      watch()?.click();
      flushSync();
      expect(watch()).toBeDefined();
      expect(document.body.querySelector('.lp-film')).toBeNull();
      expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    });
  });
});

describe('a focal point on the course still (Codex-61zsk.73)', () => {
  const CDN = 'https://cdn.test';
  const KEY = 'org-1/media-thumbnails/hero-1';
  const STILL = `${CDN}/${KEY}/lg.webp`;
  const POINT = { x: 20, y: 30, of: KEY };
  /** The pictures drawn from the course still, at every size. */
  const stills = () =>
    [...document.body.querySelectorAll<HTMLImageElement>('img')].filter((img) =>
      img.getAttribute('src')?.startsWith(`${CDN}/${KEY}/`)
    );

  it.each(
    SECTION_LAYOUTS.hero
  )('%s: crops the still round the point set on it', async (layout) => {
    await render(
      { heading: 'H', stillFocus: POINT },
      { layout, context: sampleContext({ media: { heroImageUrl: STILL } }) }
    );
    expect(stills().length, layout).toBeGreaterThan(0);
    for (const img of stills())
      expect(img.style.objectPosition).toBe('20% 30%');
  });

  it.each(
    SECTION_LAYOUTS.hero
  )('%s: draws another still from the centre, as before', async (layout) => {
    await render(
      {
        heading: 'H',
        stillFocus: { ...POINT, of: 'org-1/media-thumbnails/old' },
      },
      { layout, context: sampleContext({ media: { heroImageUrl: STILL } }) }
    );
    expect(stills().length, layout).toBeGreaterThan(0);
    for (const img of stills()) expect(img.style.objectPosition).toBe('');
  });

  it('steers the still on first paint, before the stream settles', async () => {
    const context = {
      ...sampleContext({ course: { heroImageUrl: STILL } }),
      sellPreview: new Promise<never>(() => {}),
    };
    await render(
      { heading: 'H', stillFocus: POINT },
      { layout: 'split', context }
    );
    expect(stills()).toHaveLength(1);
    expect(stills()[0].style.objectPosition).toBe('20% 30%');
  });

  it('a still with no point draws from the centre', async () => {
    await render(
      { heading: 'H' },
      {
        layout: 'split',
        context: sampleContext({ media: { heroImageUrl: STILL } }),
      }
    );
    expect(stills()[0].style.objectPosition).toBe('');
  });

  it('the creator’s own image keeps its own point, never the still’s', async () => {
    const image = {
      key: 'landing-pages/p1/images/i1',
      focus: { x: 70, y: 40 },
    };
    await render(
      { heading: 'H', image, stillFocus: POINT },
      {
        layout: 'split',
        context: sampleContext({
          media: { heroImageUrl: STILL },
          mediaBaseUrl: CDN,
        }),
      }
    );
    const img = document.body.querySelector('img');
    expect(img?.getAttribute('src')).toBe(`${CDN}/${image.key}/lg.webp`);
    expect(img?.style.objectPosition).toBe('70% 40%');
  });
});

describe('the org logo above the eyebrow (Codex-61zsk.73)', () => {
  const LOGO = { url: 'https://cdn.example/logo.png', name: 'Studio Alpha' };

  async function draw(
    layout: string,
    props: Record<string, unknown>,
    options: { orgLogo?: typeof LOGO | null; orgShader?: boolean } = {}
  ) {
    const page: KitPage = {
      design: { style: 'clean' },
      sections: [
        { id: 'hero-1', type: 'hero', enabled: true, variant: layout, props },
      ],
    };
    app = mount(PageRenderer, {
      target: document.body,
      props: {
        page,
        context: sampleContext({ media: { heroImageUrl: '/hero.jpg' } }),
        sticky: false,
        orgLogo: options.orgLogo === undefined ? LOGO : options.orgLogo,
        orgShader: options.orgShader ?? false,
      },
    });
    flushSync();
    await tick();
    await Promise.resolve();
    flushSync();
  }

  const logo = () => document.body.querySelector<HTMLImageElement>('.lp-logo');

  it.each(
    SECTION_LAYOUTS.hero
  )('%s: draws the logo first, above the eyebrow, named and never a link', async (layout) => {
    await draw(layout, { eyebrow: 'A four-stage course', heading: 'H' });
    const img = logo();
    expect(img?.getAttribute('src')).toBe(LOGO.url);
    expect(img?.getAttribute('alt')).toBe('Studio Alpha');
    expect(img?.closest('a')).toBeNull();
    const wrapper = img?.closest('.hero__logo');
    const eyebrow = document.body.querySelector('.hero__eyebrow');
    expect(wrapper?.nextElementSibling).toBe(eyebrow);
  });

  it('draws nothing when the creator hides it, or the org has none', async () => {
    await draw('statement', { heading: 'H', hideLogo: true });
    expect(logo()).toBeNull();
    unmount(app);
    app = null;
    await draw('statement', { heading: 'H' }, { orgLogo: null });
    expect(logo()).toBeNull();
    expect(document.body.querySelector('.hero__logo')).toBeNull();
  });

  // The failure can land after the page has painted, and a row taken away
  // then moves every word and section below it (sell-page-floor's "keeps
  // still as it loads", PR #677). The row stays, so the poster
  // (`:has(> .hero__logo)`) and Path still allow for a box that is there.
  it.each([
    'statement',
    'poster',
  ])('%s: a logo that fails to load keeps its row, so nothing below it moves', async (layout) => {
    await draw(layout, { eyebrow: 'A four-stage course', heading: 'H' });
    logo()?.dispatchEvent(new Event('error'));
    flushSync();
    expect(logo()?.hasAttribute('data-failed')).toBe(true);
    expect(
      document.body
        .querySelector('.hero__eyebrow')
        ?.previousElementSibling?.classList.contains('hero__logo')
    ).toBe(true);
  });

  // The page hands over a fresh logo object on every save and every brand
  // editor tick, at the same address: a failed logo stays hidden through
  // them, and its row never goes, so the words never jump. A new address is
  // tried in the same box.
  it('keeps a failed logo hidden through fresh logos, its row in place, and tries a new address', async () => {
    const props = $state({
      page: {
        design: { style: 'clean' },
        sections: [
          {
            id: 'hero-1',
            type: 'hero',
            enabled: true,
            variant: 'statement',
            props: { heading: 'H' },
          },
        ],
      } satisfies KitPage,
      context: sampleContext({ media: { heroImageUrl: '/hero.jpg' } }),
      sticky: false,
      orgLogo: { ...LOGO },
    });
    app = mount(PageRenderer, { target: document.body, props });
    flushSync();
    expect(logo()?.getAttribute('src')).toBe(LOGO.url);
    logo()?.dispatchEvent(new Event('error'));
    flushSync();
    const row = document.body.querySelector('.hero__logo');
    expect(logo()?.hasAttribute('data-failed')).toBe(true);

    // A save's refetch: the same logo, a fresh object.
    props.orgLogo = { ...LOGO };
    flushSync();
    expect(document.body.querySelector('.hero__logo')).toBe(row);
    expect(logo()?.hasAttribute('data-failed')).toBe(true);

    props.orgLogo = { ...LOGO, url: 'https://cdn.example/logo.svg' };
    flushSync();
    expect(logo()?.getAttribute('src')).toBe('https://cdn.example/logo.svg');
    expect(logo()?.hasAttribute('data-failed')).toBe(false);

    // That one fails too; the brand editor, closed unsaved, goes back to the
    // first. The row has held its place throughout.
    logo()?.dispatchEvent(new Event('error'));
    flushSync();
    props.orgLogo = { ...LOGO };
    flushSync();
    expect(document.body.querySelector('.hero__logo')).toBe(row);
  });

  it('forces the plate on a cover and on the shader; elsewhere it reads the ink', async () => {
    await draw('cover', { heading: 'H' });
    expect(logo()?.hasAttribute('data-plate')).toBe(true);
    unmount(app);
    app = null;
    await draw('statement', { heading: 'H' }, { orgShader: true });
    expect(logo()?.hasAttribute('data-plate')).toBe(true);
    unmount(app);
    app = null;
    await draw('statement', { heading: 'H' });
    expect(logo()?.hasAttribute('data-plate')).toBe(false);
  });

  it('spans the statement grid with the eyebrow and headline, and joins the poster’s drop', () => {
    const hero = cssRules('HeroBlock.svelte');
    const span = [...hero].find(([selector]) =>
      selector.includes('.hero-statement > .hero__logo')
    );
    expect(span?.[1].get('grid-column')).toBe('1 / -1');
    const poster = cssRules('HeroPoster.svelte');
    const drop = [...poster].find(([selector]) =>
      selector.includes('.hero__logo)) .hero-poster__media')
    );
    // The kit's box, the one OrgLogo draws (kit.css `--lp-logo-box`).
    expect(drop?.[1].get('--_logo')).toBe(
      'calc(var(--lp-logo-box) + var(--lp-stack))'
    );
  });
});

describe('the facts line under the lede (Codex-61zsk.73)', () => {
  it('draws the course facts on the shared line, one unbroken fact each, after the words', async () => {
    const context = sampleContext({ media: { heroImageUrl: '/hero.jpg' } });
    await render({ heading: 'H', body: 'The words.' }, { context });
    const expected = heroFacts(context);
    expect(expected.length).toBeGreaterThan(1);
    const line = document.body.querySelector('.hero__lede > .lp-facts');
    expect(line?.classList.contains('hero__facts')).toBe(true);
    expect(line?.previousElementSibling?.classList.contains('lp-text')).toBe(
      true
    );
    const facts = [...(line?.querySelectorAll('.lp-facts__fact') ?? [])];
    expect(facts.map((fact) => fact.textContent?.replace(/^, /, ''))).toEqual(
      expected
    );
    // The old run's dots were spans of their own, which a wrap could strand.
    expect(line?.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it('keeps one stack between the lede’s words and the line', () => {
    const rule = [...cssRules('HeroBlock.svelte')].find(([selector]) =>
      selector.includes('> :global(.hero__facts)')
    );
    expect(rule?.[0]).toContain('.hero__lede:has(> :global(.lp-text))');
    expect(rule?.[1].get('margin-block-start')).toBe('var(--lp-stack)');
  });
});

// Codex-61zsk.73: the centred hero drew the statement's picture, the full
// column (past it in Bold and Poster), so the two layouts differed only in
// alignment. Its picture now supports the words: framed under them at the
// reading measure. Source assertions, the weaker instrument: jsdom lays
// nothing out, so the lead's browser pass measures the paint.
describe('the centred hero’s framed picture (Codex-61zsk.73)', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const hero = componentRules(join(here, 'HeroBlock.svelte'));
  const sheet = (style: PageStyleId) =>
    sheetRules(join(here, `../../styles/style-${style}.css`));
  const framing = (rules: CssRule[]) =>
    rules.filter((rule) => rule.selector.includes('.hero-centered__media'));
  const own = hero.filter((rule) => rule.selector === '.hero-centered__media');

  it('sits under the words, beside them in the section’s column, in its ratio', async () => {
    await render(
      { heading: 'H', body: 'Six calm weeks.' },
      {
        layout: 'centered',
        context: sampleContext({ course: { heroImageUrl: '/hero.jpg' } }),
      }
    );
    const words = document.body.querySelector('.hero-centered');
    const frame = document.body.querySelector('.hero-centered__media');
    expect(frame?.querySelector('img')?.getAttribute('src')).toBe('/hero.jpg');
    expect(words?.nextElementSibling).toBe(frame);
    expect(
      frame
        ?.querySelector<HTMLElement>('.lp-media')
        ?.style.getPropertyValue('aspect-ratio')
    ).toBe('var(--_ratio)');
  });

  it('is as wide as the reading measure, centred: 4:3 on a phone, 3:2 wide', () => {
    const base = own.find((rule) => rule.within.length === 0)?.decls;
    expect(base?.get('justify-self')).toBe('center');
    expect(base?.get('inline-size')).toBe('100%');
    expect(base?.get('max-inline-size')).toBe(
      'calc(var(--lp-measure) * var(--lp-measure-unit))'
    );
    // Counted in the body's `0`s at the body's size, as a paragraph's is.
    expect(base?.get('--lp-measure-unit')).toBe('var(--lp-zero-body)');
    expect(base?.get('font-family')).toBe('var(--lp-font-body)');
    expect(base?.get('font-size')).toBe('var(--lp-size-body)');
    expect(base?.get('font-weight')).toBe('var(--lp-weight-body)');
    expect(base?.get('--_ratio')).toBe('4 / 3');
    expect(
      own
        .filter((rule) => rule.within.length > 0)
        .map((rule) => [rule.within, rule.decls.get('--_ratio')])
    ).toEqual([[['@container (min-width: 48rem)'], '3 / 2']]);
  });

  it('is never bled: no rule, in any Style, pulls it to the band’s edge or foot', () => {
    const moves = (rule: CssRule) =>
      [...rule.decls.keys()].some(
        (property) =>
          property.startsWith('margin') ||
          property === 'grid-column' ||
          property === 'inline-size' ||
          property === 'max-inline-size' ||
          property === 'justify-self'
      );
    expect(
      framing(hero).filter(
        (rule) => rule.selector !== '.hero-centered__media' && moves(rule)
      )
    ).toEqual([]);
    for (const style of PAGE_STYLE_IDS)
      expect(framing(sheet(style)).filter(moves), style).toEqual([]);
    // The statement still bleeds in Bold and meets Poster's foot.
    expect(
      hero
        .find(
          (rule) =>
            rule.selector ===
            ":global(.lp[data-lp-style='bold']) .hero-statement__media"
        )
        ?.decls.get('grid-column')
    ).toBe('bleed');
    expect(
      sheet('poster')
        .find(
          (rule) =>
            rule.selector.endsWith(' .hero-statement__media') &&
            rule.decls.has('margin-block-end')
        )
        ?.decls.get('margin-block-end')
    ).toBe('calc(-1 * var(--lp-pad))');
  });

  it('keeps Studio’s print, its paper frame and its tilt, and Poster’s block', () => {
    const studio = framing(sheet('studio'));
    expect(
      studio.some(
        (rule) =>
          rule.decls.get('border') ===
          'var(--_print-edge) solid var(--_print-paper)'
      )
    ).toBe(true);
    expect(studio.some((rule) => rule.decls.get('rotate') === '-1.4deg')).toBe(
      true
    );
    expect(
      framing(sheet('poster')).some(
        (rule) =>
          rule.selector.endsWith('::before') &&
          rule.decls.get('background') === 'var(--_poster-block)'
      )
    ).toBe(true);
  });
});
