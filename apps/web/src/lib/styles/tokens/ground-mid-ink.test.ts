// @vitest-environment node
/**
 * Words readable on a MID-TONE ground (round B1, Codex-4mxee.2.2).
 *
 * An org with its own ground gets its inks from `[data-org-bg]` in
 * org-brand.css: a pole capped at lightness 0.9, a secondary mixed 62% (70%
 * in dark) back towards the page, a tertiary at a fixed lightness. Near the
 * black-or-white pivot that left a teal ground's heading at 3.9:1 and its
 * quiet lines near 2.5:1, and the card surface stepped TOWARDS the white ink.
 *
 * The rules are read from the stylesheet and evaluated here: the last
 * `[data-org-bg]` declaration of each token in a theme wins, as in the
 * cascade; `var()`s resolve to the inputs the org layout writes (the ground,
 * and its `--brand-ground-y` from `groundLuminance`, exactly as the writers
 * compute it); colours paint as the engines paint them (OKLab mix, OKLCH to
 * 8-bit sRGB, clipped). A light and a dark ground must keep today's colours
 * exactly; a teal and three mid greys must reach 4.5:1 on the page and the
 * card.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { BRAND_DEFAULT_ACCENT } from '$lib/brand-editor/defaults';
import { groundLuminance, madeDarkGround } from '$lib/brand-editor/ground';
import { contrastRatio } from '$lib/brand-editor/ink';
import {
  hexToOklch,
  oklchToSrgb,
  srgbToHex,
} from '$lib/brand-editor/oklch-math';

const here = dirname(fileURLToPath(import.meta.url));
const ORG_BRAND = readFileSync(join(here, 'org-brand.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  ''
);

type Theme = 'light' | 'dark';
const GROUND: Record<Theme, string> = {
  light: 'var(--brand-bg, white)',
  dark: 'var(--brand-bg-dark, var(--brand-bg, #1a1a2e))',
};
const GROUND_Y: Record<Theme, string> = {
  light: '--brand-ground-y',
  dark: '--brand-ground-dark-y',
};
const isDark = (selector: string) => /dark/.test(selector);

/**
 * Every top-level `[data-org-bg]` declaration for a theme, in source order;
 * `todayOnly` reads just the theme's first ground rule (the one that paints
 * `--color-background`), which is what the page painted before round B1.
 */
function declarations(theme: Theme, todayOnly = false): Map<string, string> {
  const out = new Map<string, string>();
  let seenBase = false;
  for (const [, selector, body] of ORG_BRAND.matchAll(
    /([^{}@]+)\{([^{}]*)\}/g
  )) {
    const list = selector.split(',').map((s) => s.trim());
    const applies =
      theme === 'light'
        ? list.includes('[data-org-bg]')
        : list.some((s) => s.includes('[data-org-bg]') && isDark(s));
    if (!applies) continue;
    const base = body.includes('--color-background:');
    if (todayOnly && (seenBase || !base)) continue;
    if (base) seenBase = true;
    for (const [, name, value] of body.matchAll(/(--[\w-]+):\s*([^;]+);/g))
      out.set(name, value.replace(/\s+/g, ' ').trim());
  }
  return out;
}

// ── A small evaluator for the stylesheet's own arithmetic ──────────────────
type Env = Record<string, number>;
function evaluate(src: string, env: Env): number {
  const tokens =
    src.match(/\d*\.\d+(?:e-?\d+)?%?|\d+(?:e-?\d+)?%?|[a-z]+|[-+*/(),]/gi) ??
    [];
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  const expr = (): number => {
    let v = term();
    while (peek() === '+' || peek() === '-')
      v = next() === '+' ? v + term() : v - term();
    return v;
  };
  const term = (): number => {
    let v = factor();
    while (peek() === '*' || peek() === '/')
      v = next() === '*' ? v * factor() : v / factor();
    return v;
  };
  const args = (): number[] => {
    expect(next()).toBe('(');
    const out = [expr()];
    while (peek() === ',') {
      next();
      out.push(expr());
    }
    expect(next()).toBe(')');
    return out;
  };
  const factor = (): number => {
    const t = next();
    if (t === '-') return -factor();
    if (t === '(') {
      const v = expr();
      expect(next()).toBe(')');
      return v;
    }
    if (/^[\d.]/.test(t))
      return t.endsWith('%') ? Number(t.slice(0, -1)) / 100 : Number(t);
    if (t === 'calc') return args()[0];
    if (t === 'clamp') {
      const [lo, v, hi] = args();
      return Math.max(lo, Math.min(v, hi));
    }
    if (t === 'min') return Math.min(...args());
    if (t === 'max') return Math.max(...args());
    if (t === 'abs') return Math.abs(args()[0]);
    if (t in env) return env[t];
    throw new Error(`cannot evaluate "${t}" in ${src}`);
  };
  const v = expr();
  expect(i, src).toBe(tokens.length);
  return v;
}

/** Splits a function body at its top-level commas or spaces. */
function split(body: string, by: ',' | ' '): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of body) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === by && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const paint = (l: number, c: number, h: number) => {
  const { r, g, b } = oklchToSrgb(
    Math.min(1, Math.max(0, l)),
    Math.max(0, c),
    h
  );
  return srgbToHex(r, g, b);
};
function mixOklab(a: string, b: string, p: number): string {
  const lab = (hex: string) => {
    const o = hexToOklch(hex);
    if (!o) throw new Error(hex);
    const r = (o.h * Math.PI) / 180;
    return [o.l, o.c * Math.cos(r), o.c * Math.sin(r)];
  };
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  const [l, x, y] = [
    l1 * p + l2 * (1 - p),
    a1 * p + a2 * (1 - p),
    b1 * p + b2 * (1 - p),
  ];
  return paint(l, Math.hypot(x, y), (Math.atan2(y, x) * 180) / Math.PI);
}

/** What the page paints for each token, for an org ground in a theme. */
function tokens(ground: string, theme: Theme, todayOnly = false) {
  const decls = declarations(theme, todayOnly);
  const gy = Number(groundLuminance(ground, theme));
  const g = hexToOklch(ground);
  if (!g) throw new Error(ground);
  const env: Env = { l: g.l, c: g.c, h: g.h };

  /** A value with its custom-property inputs substituted. */
  const resolveNumbers = (value: string): string =>
    value
      .replace(
        new RegExp(`var\\(${GROUND_Y[theme]}(?:, [\\d.]+)?\\)`, 'g'),
        String(gy)
      )
      .replace(
        /var\((--_[\w-]+)\)/g,
        (_, name) => `(${resolveNumbers(decls.get(name) ?? 'NaN')})`
      );
  const colour = (value: string, seen: Record<string, string>): string => {
    const v = value.trim();
    const named = v.match(/^var\((--color-[\w-]+)\)$/);
    if (named) return seen[named[1]] ?? token(named[1], seen);
    const rel = v.match(/^oklch\(from (.+)\)$/);
    if (rel) {
      expect(rel[1].startsWith(`${GROUND[theme]} `), v).toBe(true);
      const [l, c, h] = split(
        resolveNumbers(rel[1].slice(GROUND[theme].length)),
        ' '
      );
      return paint(evaluate(l, env), evaluate(c, env), evaluate(h, env));
    }
    const mix = v.match(/^color-mix\(in oklab, (.+)\)$/);
    if (mix) {
      const [a, b] = split(mix[1], ',');
      const share = a.match(/^(.+?) ((?:calc\(.+\))|[\d.]+%)$/);
      expect(share, a).not.toBeNull();
      const [, first, p] = share as RegExpMatchArray;
      return mixOklab(
        colour(first, seen),
        colour(b, seen),
        evaluate(resolveNumbers(p), env)
      );
    }
    throw new Error(`unmodelled colour: ${v}`);
  };
  const token = (name: string, seen: Record<string, string> = {}): string => {
    const value = decls.get(name);
    if (!value) throw new Error(`${theme}: no ${name}`);
    if (value === GROUND[theme]) return ground.toUpperCase();
    seen[name] = colour(value, seen);
    return seen[name];
  };
  const page = ground.toUpperCase();
  return {
    page,
    card: token('--color-surface-card'),
    text: token('--color-text'),
    heading: token('--color-text-primary'),
    secondary: token('--color-text-secondary'),
    tertiary: token('--color-text-tertiary'),
  };
}

const inks = ['text', 'heading', 'secondary', 'tertiary'] as const;
function failures(ground: string, theme: Theme): string[] {
  const t = tokens(ground, theme);
  return inks.flatMap((ink) =>
    (['page', 'card'] as const).flatMap((on) => {
      const ratio = contrastRatio(t[ink], t[on]) ?? 0;
      return ratio < 4.5
        ? [`${theme} ${ground} ${ink} on ${on}: ${ratio.toFixed(2)}`]
        : [];
    })
  );
}

describe('a mid-tone ground', () => {
  test.each([
    // B1's teal; a grey on the white-ink side; #808080, white by the old
    // lightness test but black by luminance; a grey on the black-ink side.
    ['#0F766E', 'light'],
    ['#6B6B6B', 'light'],
    ['#808080', 'light'],
    ['#8A8A8A', 'light'],
    ['#0F766E', 'dark'],
    ['#6B6B6B', 'dark'],
  ] as const)('%s (%s): the heading and the quiet lines reach 4.5:1 on the page and the card', (ground, theme) => {
    expect(failures(ground, theme)).toEqual([]);
  });

  test('the card steps away from the white ink, under the ground', () => {
    const t = tokens('#0F766E', 'light');
    expect(hexToOklch(t.card)?.l ?? 1).toBeLessThan(hexToOklch(t.page)?.l ?? 0);
  });
});

describe('a light or a dark ground keeps today’s colours', () => {
  // of-blood-and-bones' two grounds, and the platform's own two.
  test.each([
    ['#F6EFE6', 'light'],
    ['#FFFFFF', 'light'],
    ['#200000', 'dark'],
    ['#171717', 'dark'],
  ] as const)('%s (%s): every token as the ground rule alone paints it', (ground, theme) => {
    expect(tokens(ground, theme)).toEqual(tokens(ground, theme, true));
  });
});

test('the model reads the rule it replaces: today, teal’s heading fails', () => {
  // Calibration: on the ground rule alone, B1's teal heading is 3.9:1.
  const t = tokens('#0F766E', 'light', true);
  expect(contrastRatio(t.text, t.page)).toBeLessThan(4.5);
});

/**
 * The heading in dark mode (Codex-4mxee.2.3). An org with a ground of its own
 * now has a dark ground in dark mode, made from it when none is saved, so a
 * heading colour saved for the light theme only must not follow it there:
 * of-blood-and-bones saves a cream ground and a #3F1F1D heading (Codex-kx0no),
 * about 1.3:1 on the dark ground. Its dark heading is the dark ground's ink;
 * a dark heading the org saved is kept.
 */
describe('the heading in dark mode', () => {
  const OBB = { ground: '#FFEFE8', heading: '#3F1F1D' };

  /** `--color-heading` from org-brand.css's dark `[data-org-brand]` rule. */
  const rule = [...ORG_BRAND.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].find(
    ([, selector, body]) =>
      selector.includes("[data-theme='dark'] [data-org-brand]") &&
      body.includes('--color-heading:')
  );
  const chain = rule?.[2].match(/--color-heading:\s*([^;]+);/)?.[1].trim();

  /** A `var()` chain resolved against what the page has. */
  function resolve(value: string, has: Record<string, string>): string {
    const v = value.trim();
    const ref = v.match(/^var\((--[\w-]+)(?:,\s*(.+))?\)$/);
    if (!ref) return v;
    const [, name, fallback] = ref;
    if (name in has) return has[name];
    if (fallback === undefined) throw new Error(`${name} unset in ${value}`);
    return resolve(fallback, has);
  }

  function darkHeading(saved: Record<string, string>) {
    const ground = madeDarkGround(OBB.ground);
    if (!ground || !chain) throw new Error('no dark ground or heading rule');
    const t = tokens(ground, 'dark');
    const heading = resolve(chain, {
      ...saved,
      '--color-text-primary': t.heading,
    });
    return { ...t, drawn: heading };
  }

  test('with no dark heading saved, it is the dark ground’s ink, at 4.5:1 or more', () => {
    const t = darkHeading({ '--brand-heading-color': OBB.heading });
    expect(t.drawn).toBe(t.heading);
    expect(contrastRatio(t.drawn, t.page)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(t.drawn, t.card)).toBeGreaterThanOrEqual(4.5);
  });

  test('the light heading would not read there (calibration)', () => {
    const t = darkHeading({});
    expect(contrastRatio(OBB.heading, t.page)).toBeLessThan(1.5);
  });

  test('a dark heading the org saved is kept', () => {
    const t = darkHeading({
      '--brand-heading-color': OBB.heading,
      '--brand-heading-color-dark': '#F5D0C5',
    });
    expect(t.drawn).toBe('#F5D0C5');
  });
});

/**
 * org-brand.css drift (Codex-kqpnb). An unset accent paints the platform
 * amber on purpose: it IS the saved default accent (the owner's rule), so the
 * fallback is pinned to the saved value rather than "fixed". The
 * `[data-org-brand] .content-card` shadow rule matched nothing (ContentCard's
 * root is `.cc`), so it is gone, not retargeted: retargeted, it would have
 * changed every org's cards.
 */
describe('org-brand.css drift (Codex-kqpnb)', () => {
  test('an unset accent falls back to the saved default accent', () => {
    const fallback = ORG_BRAND.match(
      /--color-brand-accent: var\(--brand-accent, var\((--color-[\w-]+)\)\);/
    )?.[1];
    expect(fallback).toBeDefined();
    const palette = readFileSync(join(here, 'colors.css'), 'utf8');
    const painted = palette.match(
      new RegExp(`${fallback}: (#[0-9a-fA-F]{6});`)
    )?.[1];
    expect(painted?.toUpperCase()).toBe(BRAND_DEFAULT_ACCENT.toUpperCase());
  });

  test('no rule names the dead .content-card class', () => {
    expect(ORG_BRAND).not.toMatch(/\.content-card\b/);
  });
});
