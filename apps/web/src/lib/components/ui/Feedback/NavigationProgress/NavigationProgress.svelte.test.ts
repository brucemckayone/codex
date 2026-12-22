/**
 * The page-load bar draws in the org's brand colour on org pages (Codex-451j0).
 *
 * THE DEFECT. One bar, mounted by the ROOT layout, painting
 * `--color-interactive`. `org-brand.css` remaps that token to the brand colour,
 * but only on `[data-org-brand]` (`.org-layout`), and a custom property reaches
 * an element by INHERITANCE alone. The root bar is not a descendant of
 * `.org-layout`, so on every org page it drew the platform colour.
 *
 * THE FIX, and what is pinned here: each brand scope (the org layout, and the
 * `(auth)` layout on an org host) mounts its own instance INSIDE itself
 * (`placement="brand"`), and the root instance stands down while one is
 * mounted. So:
 *   1. a page with no brand scope still gets the root bar;
 *   2. an org page gets exactly ONE bar, and it is the one inside the carrier;
 *   3. an unbranded org still gets a visible bar, on the platform default;
 *   4. hand-offs never show two bars or none: org → auth on one host swaps one
 *      brand scope for another mid-navigation, the two may briefly overlap,
 *      and when the last brand scope goes the root bar takes over;
 *   5. what the bar paints is a token `org-brand.css` remaps in BOTH themes —
 *      light to `--brand-color`, dark to `--brand-color-dark` FIRST.
 *
 * WHY ANCESTRY AND NOT A COMPUTED COLOUR. jsdom resolves no `var()`, so a
 * computed `background` would be empty here whatever the cascade did. Cases
 * 2-4 assert the thing inheritance actually keys on — the bar's ancestor chain
 * — and case 5 asserts the chain it inherits, rule by rule, from the source.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'svelte/compiler';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { FADE_MS } from '$lib/motion/springs';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import NavigationProgress from './NavigationProgress.svelte';
import { wait } from './navigation-progress-scope.svelte';

// The bar shows while `navigating.to` is set. A getter, so each case can point
// it before mounting.
const { nav } = vi.hoisted(() => ({ nav: { to: null as unknown } }));
vi.mock('$app/state', () => ({
  navigating: {
    get to() {
      return nav.to;
    },
  },
}));

type Mounted = ReturnType<typeof mount>;
let mounted: Mounted[] = [];

/**
 * Mount a bar. By default the wait has outlasted the place's fade by then
 * (Codex-4mxee.10.18), so a bar in flight shows; `waited: false` mounts it
 * at the press.
 */
function mountBar(
  placement: 'root' | 'brand',
  target: Element,
  { waited = true } = {}
): Mounted {
  const component = mount(NavigationProgress, { target, props: { placement } });
  mounted.push(component);
  flushSync();
  if (waited) pass(FADE_MS);
  return component;
}

/** Let `ms` of the wait pass. */
function pass(ms: number): void {
  vi.advanceTimersByTime(ms);
  flushSync();
}

/** Tear one bar down mid-test, as a layout swap does. */
function unmountBar(component: Mounted): void {
  unmount(component);
  mounted = mounted.filter((c) => c !== component);
  flushSync();
}

/** A stand-in for `.org-layout`: the element that carries the brand remap. */
function orgLayout({ branded }: { branded: boolean }): HTMLElement {
  const el = document.createElement('div');
  el.className = 'org-layout';
  if (branded) el.setAttribute('data-org-brand', '');
  // `appendChild`, not `append`: workers-types shadows DOM `append` in web tsc.
  document.body.appendChild(el);
  return el;
}

const bars = () => [...document.querySelectorAll('[role="progressbar"]')];

beforeEach(() => {
  vi.useFakeTimers();
  nav.to = { url: new URL('http://of-blood-and-bones.lvh.me:3000/explore') };
});

afterEach(() => {
  for (const component of mounted) unmount(component);
  mounted = [];
  flushSync();
  document.body.innerHTML = '';
  // One wait per document: forget this case's before the next.
  wait.end();
  vi.useRealTimers();
});

describe('NavigationProgress: one bar, drawn inside the brand scope', () => {
  test('a page with no brand scope draws the root bar', () => {
    mountBar('root', document.body);

    expect(bars()).toHaveLength(1);
    expect(bars()[0].closest('[data-org-brand]')).toBeNull();
  });

  test('an org page draws exactly one bar, the one inside [data-org-brand]', () => {
    // Root first, as in the real tree: the root layout renders its bar BEFORE
    // `{@render children()}`, which is where the org layout mounts.
    mountBar('root', document.body);
    const carrier = orgLayout({ branded: true });
    mountBar('brand', carrier);

    // Two bars would stack the platform colour's glow under the brand's.
    expect(bars()).toHaveLength(1);
    expect(bars()[0].closest('[data-org-brand]')).toBe(carrier);
  });

  test('an unbranded org still draws a visible bar, on the platform default', () => {
    mountBar('root', document.body);
    const carrier = orgLayout({ branded: false });
    mountBar('brand', carrier);

    expect(bars()).toHaveLength(1);
    // Inside the org layout, but with no `[data-org-brand]` above it, so
    // `--color-interactive` is the `:root` default it always was.
    expect(carrier.contains(bars()[0])).toBe(true);
    expect(bars()[0].closest('[data-org-brand]')).toBeNull();
  });

  test('org → auth on one host: the incoming brand scope draws the one bar', () => {
    mountBar('root', document.body);
    const org = mountBar('brand', orgLayout({ branded: true }));
    expect(bars()).toHaveLength(1);

    // SvelteKit tears the org layout down and mounts the (auth) layout while
    // `navigating` is still set: it only clears it after the new tree renders.
    unmountBar(org);
    const auth = orgLayout({ branded: true });
    mountBar('brand', auth);

    expect(bars()).toHaveLength(1);
    expect(bars()[0].closest('[data-org-brand]')).toBe(auth);
  });

  test('two brand scopes mounted at once still draw one bar, the newest', () => {
    // If the outgoing layout were still mounted when the incoming one mounts,
    // the count would sit at 2 — and both would draw without the newest rule.
    mountBar('root', document.body);
    const outgoing = orgLayout({ branded: true });
    const org = mountBar('brand', outgoing);
    const incoming = orgLayout({ branded: true });
    mountBar('brand', incoming);

    expect(bars()).toHaveLength(1);
    expect(bars()[0].closest('[data-org-brand]')).toBe(incoming);

    unmountBar(org);
    expect(bars()).toHaveLength(1);
    expect(bars()[0].closest('[data-org-brand]')).toBe(incoming);
  });

  test('the root bar takes over when the last brand scope unmounts mid-navigation', () => {
    mountBar('root', document.body);
    const org = mountBar('brand', orgLayout({ branded: true }));
    expect(bars()).toHaveLength(1);

    // Leaving the org tree for a route with no brand scope (an (auth) page
    // whose org branding did not resolve) while the navigation is in flight.
    unmountBar(org);

    expect(bars()).toHaveLength(1);
    expect(bars()[0].closest('.org-layout')).toBeNull();
  });

  test('shows no bar for a wait shorter than the place’s fade, and one after it', () => {
    mountBar('brand', orgLayout({ branded: true }), { waited: false });
    expect(bars()).toHaveLength(0);

    pass(FADE_MS - 1);
    expect(bars()).toHaveLength(0);

    pass(1);
    expect(bars()).toHaveLength(1);
  });

  test('a bar a layout swap mounts mid-wait does not count the wait again', () => {
    const org = mountBar('brand', orgLayout({ branded: true }), {
      waited: false,
    });
    pass(FADE_MS - 40);
    unmountBar(org);
    mountBar('brand', orgLayout({ branded: true }), { waited: false });

    pass(40);
    expect(bars()).toHaveLength(1);
  });

  test('draws nothing while no navigation is in flight', () => {
    nav.to = null;
    mountBar('root', document.body);
    mountBar('brand', orgLayout({ branded: true }));

    expect(bars()).toHaveLength(0);
  });
});

// ── 5. The colour source: what the bar paints, and what that token becomes ──

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

type CssNode = {
  type: string;
  property?: string;
  value?: string;
  prelude?: { start: number; end: number } | string;
  block?: { children: CssNode[] } | null;
};

/** The bar's own top-level rules, read with svelte's parser (comments dropped). */
function componentRules(): Map<string, Map<string, string>> {
  const source = readFileSync(
    join(import.meta.dirname, 'NavigationProgress.svelte'),
    'utf8'
  );
  const rules = new Map<string, Map<string, string>>();
  for (const node of (parse(source, { modern: true }).css?.children ??
    []) as unknown as CssNode[]) {
    if (node.type !== 'Rule' || typeof node.prelude !== 'object') continue;
    const decls = new Map<string, string>();
    for (const d of node.block?.children ?? [])
      if (d.type === 'Declaration')
        decls.set(d.property ?? '', squash(d.value ?? ''));
    rules.set(
      squash(source.slice(node.prelude.start, node.prelude.end)),
      decls
    );
  }
  return rules;
}

/**
 * org-brand.css's top-level rules as `{ selectors, body }`, comments stripped
 * FIRST so a commented-out declaration can satisfy nothing. Rules inside an
 * at-rule are skipped: the remap this file depends on is unconditional.
 */
function orgBrandRules(): { selectors: string[]; body: string }[] {
  const css = readFileSync(
    join(import.meta.dirname, '../../../../styles/tokens/org-brand.css'),
    'utf8'
  ).replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: { selectors: string[]; body: string }[] = [];
  let prelude = '';
  for (let i = 0; i < css.length; i++) {
    if (css[i] !== '{') {
      prelude += css[i];
      continue;
    }
    let depth = 1;
    let j = i + 1;
    for (; j < css.length && depth > 0; j++) {
      if (css[j] === '{') depth++;
      if (css[j] === '}') depth--;
    }
    const head = squash(prelude);
    if (!head.startsWith('@'))
      rules.push({
        selectors: head.split(',').map((s) => s.trim()),
        body: css.slice(i + 1, j - 1),
      });
    prelude = '';
    i = j - 1;
  }
  return rules;
}

/**
 * The value `token` is given by the org-brand.css rules that list `selector` —
 * the LAST such declaration, since that is the one the cascade keeps.
 */
function remapOf(token: string, selector: string): string | undefined {
  const declaration = new RegExp(`(?:^|[;\\s])${token}\\s*:([^;]+);`);
  return orgBrandRules()
    .filter((r) => r.selectors.includes(selector))
    .map((r) => r.body.match(declaration)?.[1])
    .filter((v): v is string => v !== undefined)
    .map(squash)
    .at(-1);
}

/**
 * `remapOf`, following a private source the remap reads whole: org-brand.css
 * gives `--color-focus` its brand chain through `--_focus-src`, the value its
 * nudge starts from (Codex-mik4h; ground-nudge-css.test.ts pins the nudge).
 */
function resolvedRemapOf(token: string, selector: string): string | undefined {
  const value = remapOf(token, selector);
  const source = value?.match(/^var\((--_[\w-]+)\)$/)?.[1];
  return source ? remapOf(source, selector) : value;
}

/** A brand chain, behind a fine-tune override when the token has one. */
function chainPattern(chain: string, override: string): RegExp {
  const behind = override ? `var\\(${override}, ${chain}\\)` : chain;
  return new RegExp(`^${behind}$`);
}

describe('NavigationProgress: paints tokens the brand remaps in both themes', () => {
  const bar = componentRules().get('.bar');
  /** Every custom property the bar's fill and glow read. */
  const painted = [
    ...`${bar?.get('background')} ${bar?.get('box-shadow')}`.matchAll(
      /var\((--[\w-]+)/g
    ),
  ].map((m) => m[1]);

  test('the bar paints its fill and glow from tokens, not literals', () => {
    // Guards the guard: an empty list would make the remap checks vacuous.
    expect(painted).toEqual(['--color-interactive', '--color-focus']);
  });

  // The focus colour has a fine-tune override of its own (`--brand-focus`),
  // read before the brand colour.
  const OVERRIDES = [
    ['--color-interactive', ''],
    ['--color-focus', '--brand-focus'],
  ];

  test.each(
    OVERRIDES
  )('light: [data-org-brand] remaps %s to --brand-color', (token, override) => {
    expect(painted).toContain(token);
    expect(resolvedRemapOf(token, '[data-org-brand]')).toMatch(
      chainPattern(
        'var\\(--brand-color, var\\(--color-primary-\\d+\\)\\)',
        override
      )
    );
  });

  test.each(
    OVERRIDES
  )('dark: [data-theme=dark] [data-org-brand] remaps %s to --brand-color-dark first', (token, override) => {
    expect(painted).toContain(token);
    // The dark slot first, the light brand next, a dark platform step last:
    // the same chain every other branded control in dark mode reads.
    expect(
      resolvedRemapOf(token, "[data-theme='dark'] [data-org-brand]")
    ).toMatch(
      chainPattern(
        'var\\(--brand-color-dark, var\\(--brand-color, var\\(--color-primary-\\d+\\)\\)\\)',
        override
      )
    );
  });
});
