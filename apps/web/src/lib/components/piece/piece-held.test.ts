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
      for (const selector of source
        .slice(node.prelude.start, node.prelude.end)
        .split(','))
        rules.set(within + squash(selector), decls);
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

/** The value both give `property`, failing with both names when one is missing. */
function same(pageRule: string, heldRule: string, property: string) {
  const a = page.get(pageRule)?.get(property);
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
