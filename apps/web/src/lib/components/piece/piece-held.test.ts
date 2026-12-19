// @vitest-environment node
/**
 * The held page is drawn as the piece's page lays itself out
 * (Codex-4mxee.10.18 step 2), so when the page is drawn under it nothing
 * moves: its boxes are ContentDetailView's piece look's, rule for rule. A
 * SOURCE test, read with svelte's own parser (comments dropped): a change to
 * one look's grid, hero or title that the other does not follow fails here.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'svelte/compiler';
import { describe, expect, it } from 'vitest';

type CssNode = {
  type: string;
  name?: string;
  prelude?: { start: number; end: number } | string;
  property?: string;
  value?: string;
  block?: { children: CssNode[] } | null;
};

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** A component's rules: `selector` or `@container <query> selector` to its declarations. */
function rulesOf(file: string): Map<string, Map<string, string>> {
  const source = readFileSync(join(import.meta.dirname, file), 'utf8');
  const rules = new Map<string, Map<string, string>>();
  const walk = (nodes: CssNode[], within: string) => {
    for (const node of nodes) {
      if (node.type === 'Atrule' && node.block) {
        const query = typeof node.prelude === 'string' ? node.prelude : '';
        walk(node.block.children, `@${node.name} ${squash(query)} `);
      }
      if (node.type !== 'Rule' || typeof node.prelude !== 'object') continue;
      const decls = new Map<string, string>();
      for (const d of node.block?.children ?? [])
        if (d.type === 'Declaration')
          decls.set(d.property ?? '', squash(d.value ?? ''));
      // A selector met again adds to what it had, a later value winning, as the cascade does.
      for (const selector of source
        .slice(node.prelude.start, node.prelude.end)
        .split(',')) {
        const key = within + squash(selector);
        rules.set(key, new Map([...(rules.get(key) ?? []), ...decls]));
      }
    }
  };
  walk(
    (parse(source, { modern: true }).css?.children ??
      []) as unknown as CssNode[],
    ''
  );
  return rules;
}

const page = rulesOf('../content/ContentDetailView.svelte');
const held = rulesOf('PieceHeld.svelte');
// The blocks the held page's shapes stand in for (step 3b).
const maker = rulesOf('PieceMaker.svelte');
const actions = rulesOf('PieceActions.svelte');
const about = rulesOf('PieceAbout.svelte');
const route = rulesOf(
  '../../../routes/_org/[slug]/(space)/content/[contentSlug]/+page.svelte'
);

/** The value both give `property`, failing with both names when one is missing. */
function same(
  pageRule: string,
  heldRule: string,
  property: string,
  from: Map<string, Map<string, string>> = page
) {
  const a = from.get(pageRule)?.get(property);
  const b = held.get(heldRule)?.get(property);
  expect(a, `${pageRule} { ${property} }`).toBeDefined();
  expect(b, `${heldRule} should match ${pageRule} { ${property}: ${a} }`).toBe(
    a
  );
}

describe('the held page is laid out as the piece page', () => {
  it('has the same container', () => {
    expect(
      page.get(".content-detail[data-look='piece']")?.get('container')
    ).toBe(held.get('.piece-held__page')?.get('container'));
  });

  it('has the same grid, columns and gaps', () => {
    for (const p of ['display', 'gap', 'max-inline-size', 'margin-inline'])
      same('.pc-grid', '.piece-held__grid', p);
    // The page's foot is its own; the top and the sides are the held page's.
    const [top, sides] = page.get('.pc-grid')?.get('padding')?.split(' ') ?? [];
    expect(held.get('.piece-held__grid')?.get('padding')).toBe(
      `${top} ${sides} 0`
    );
    same('.pc-col', '.piece-held__col', 'gap');
    same('.pc-words', '.piece-held__words', 'gap');
    same(
      '@container pc (min-width: 48rem) .pc-grid',
      '@container pc (min-width: 48rem) .piece-held__grid',
      'padding-inline'
    );
    for (const p of ['max-inline-size', 'grid-template-columns', 'column-gap'])
      same(
        '@container pc (min-width: 64rem) .pc-grid:has(> .pc-aside)',
        '@container pc (min-width: 64rem) .piece-held__grid',
        p
      );
    same(
      "@container pc (min-width: 64rem) .pc-grid[data-kind='written'] .pc-words",
      "@container pc (min-width: 64rem) .piece-held__grid[data-kind='written'] .piece-held__words",
      'max-inline-size'
    );
  });

  it('has the same hero: a film’s stage, an article’s picture', () => {
    for (const p of ['aspect-ratio', 'border-radius', 'background'])
      same('.content-detail__player', '.piece-held__hero', p);
    for (const p of ['aspect-ratio', 'background'])
      same(
        '.pc-picture',
        ".piece-held__grid[data-kind='written'] .piece-held__hero",
        p
      );
  });

  it('has the same title', () => {
    for (const p of [
      'font-family',
      'font-size',
      'font-weight',
      'line-height',
      'color',
    ])
      same('.pc-title', '.piece-held__title', p);
    same(
      '@container pc (min-width: 40rem) .pc-title',
      '@container pc (min-width: 40rem) .piece-held__title',
      'font-size'
    );
  });
});

// Step 3b: what the card does not hold waits as shapes, each in its block's
// place and at its size, so the page's blocks land on them.
describe('the held page’s shapes stand where the page’s blocks land', () => {
  it('the crumb and the kind line, at their type', () => {
    same('.content-detail__breadcrumb', '.piece-held__crumb', 'font-size');
    for (const p of ['margin', 'font-size'])
      same('.pc-meta', '.piece-held__meta', p);
  });

  it('who made it: the same grid, face and lines', () => {
    for (const p of [
      'display',
      'grid-template-columns',
      'align-items',
      'gap',
      'inline-size',
      'margin',
      'padding',
    ])
      same('.piece-maker', '.piece-held__maker', p, maker);
    for (const p of [
      'inline-size',
      'justify-self',
      'grid-template-columns',
      'padding-inline-end',
    ])
      same(
        '@container pc (min-width: 40rem) .piece-maker',
        '@container pc (min-width: 40rem) .piece-held__maker',
        p,
        maker
      );
    for (const p of ['display', 'min-inline-size'])
      same('.piece-maker__words', '.piece-held__maker-words', p, maker);
    same(
      '.piece-maker__words span',
      '.piece-held__maker-words span',
      'font-size',
      maker
    );
  });

  it('the actions: the same row, and each pill the button’s size', () => {
    for (const p of ['display', 'grid-auto-flow', 'grid-auto-columns', 'gap'])
      same('.piece-actions', '.piece-held__actions', p, actions);
    for (const p of ['grid-auto-columns', 'justify-content'])
      same(
        '@container pc (min-width: 40rem) .piece-actions',
        '@container pc (min-width: 40rem) .piece-held__actions',
        p,
        actions
      );
    for (const p of [
      'display',
      'justify-items',
      'gap',
      'padding',
      'border-radius',
      'font-size',
      'font-weight',
    ])
      same(
        '.piece-actions__btn',
        '.piece-held__actions :global(.piece-held__pill)',
        p,
        actions
      );
    for (const p of ['inline-size', 'block-size'])
      same(
        '.piece-actions__btn :global(svg)',
        '.piece-held__actions :global(.piece-held__pill > i)',
        p,
        actions
      );
  });

  it('About: the same box, closed at the same lines', () => {
    for (const p of ['display', 'padding', 'border-radius', 'background'])
      same('.piece-about', '.piece-held__about', p, about);
    same('.piece-about__text', '.piece-held__about p', 'line-height', about);
    for (const p of ['-webkit-line-clamp', 'line-clamp'])
      same(
        ".piece-about[data-open='false'] .piece-about__text",
        '.piece-held__about p',
        p,
        about
      );
  });

  it('More beside it: the aside, the shelf’s heading and its row', () => {
    for (const p of ['display', 'align-content', 'min-inline-size'])
      same('.pc-aside', '.piece-held__aside', p);
    for (const p of ['margin', 'font-size'])
      same('.piece-more h2', '.piece-held__more h2', p, route);
    for (const p of ['display', 'grid-template-columns', 'gap'])
      same('.piece-more__row', '.piece-held__row', p, route);
    // The shelf's own shapes, while the page reads it, are the held page's.
    for (const p of ['aspect-ratio', 'border-radius'])
      same(
        '.piece-more__row :global(.piece-more__card)',
        '.piece-held__row :global(.piece-held__card)',
        p,
        route
      );
  });

  it('an article’s body, under the same rule', () => {
    for (const p of ['margin-top', 'padding-top', 'border-top'])
      same('.content-detail__body', '.piece-held__body', p);
  });

  it('a recording’s player waits as the page’s own skeleton', () => {
    for (const p of ['border-radius', 'overflow'])
      same('.audio-player-skeleton', '.piece-held__player', p);
  });
});
