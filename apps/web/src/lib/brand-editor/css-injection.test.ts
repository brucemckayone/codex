import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOKEN_OVERRIDE_MAX_ENTRIES } from '@codex/validation';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyLayoutBrandInputs,
  BRAND_PREFIX_KEYS,
  clearBrandVars,
  clearTokenOverrides,
  darkTokenOverridesToCssVars,
  endFontPreview,
  injectBrandVars,
  previewFont,
  tokenOverrideStyle,
  tokenOverridesToCssVars,
} from './css-injection';
import { groundLuminance, madeDarkGround } from './ground';
import type { BrandEditorState } from './types';

/**
 * Unit tests for the token-overrides → CSS-vars mapping used by both
 * injectBrandVars (live preview) and the SSR injection path. Both share the
 * same prefix logic and the same filter for attribute-only keys, so testing
 * the pure helper covers the behaviour for both.
 *
 * The old landing hero's and topic selector's keys (`hero-hide-*`,
 * `hero-logo-scale`, `hero-opt-*`, `topics-*`) are retired with their studio
 * controls (2026-12-17): nothing reads them, so a value an org saved before
 * must never be painted. The helper must skip them.
 */
describe('tokenOverridesToCssVars', () => {
  it('emits --brand-* prefix for keys in BRAND_PREFIX_KEYS', () => {
    const result = tokenOverridesToCssVars({
      'shader-preset': 'ether',
      'glass-tint': '#abc',
    });

    expect(result['--brand-shader-preset']).toBe('ether');
    expect(result['--brand-glass-tint']).toBe('#abc');
  });

  it('emits --color-* prefix for keys outside BRAND_PREFIX_KEYS', () => {
    const result = tokenOverridesToCssVars({
      'surface-secondary': '#fafafa',
    });

    expect(result['--color-surface-secondary']).toBe('#fafafa');
  });

  // The retired 'On Brand' key (Codex-mik4h): every label is chosen from its
  // own fill, so a saved value must not repaint them inline.
  it('ignores a saved text-on-brand, light and dark', () => {
    expect(
      tokenOverridesToCssVars({
        'text-on-brand': '#ffd700',
        'text-secondary': '#555555',
      })
    ).toEqual({ '--color-text-secondary': '#555555' });
    expect(darkTokenOverridesToCssVars({ 'text-on-brand': '#ffd700' })).toEqual(
      {}
    );
  });

  // A cut preset's params, saved before the cut, name no key a
  // live preset reads. Painted, each would be a stray `--color-shader-*`.
  it('paints no shader-* key outside BRAND_PREFIX_KEYS, light or dark', () => {
    const stored = {
      'shader-nebula-depth': '9',
      'shader-warp-strength': '1.5',
      'shader-flow-curl': '0.8',
      // Liquid Logo's own colour, dropped: it paints the palette.
      'shader-pulse-color': '#d10000',
      'text-secondary': '#555555',
    };
    expect(tokenOverridesToCssVars(stored)).toEqual({
      '--brand-shader-flow-curl': '0.8',
      '--color-text-secondary': '#555555',
    });
    expect(darkTokenOverridesToCssVars(stored)).toEqual({
      '--brand-shader-flow-curl-dark': '0.8',
      '--color-text-secondary-dark': '#555555',
    });
  });

  // What makes that skip safe: every shader key the config reads is in the
  // set. Derived from shader-config.ts, so a new param that is read but not
  // listed fails here instead of silently never painting.
  it('lists in BRAND_PREFIX_KEYS every shader key shader-config reads', () => {
    const configSrc = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        '../components/ui/ShaderHero/shader-config.ts'
      ),
      'utf8'
    );
    const read = new Set([
      ...[...configSrc.matchAll(/rv\(\s*'(shader-[\w-]+)'/g)].map((m) => m[1]),
      ...[
        ...configSrc.matchAll(/readBrandVar\(\s*style,\s*'(shader-[\w-]+)'/g),
      ].map((m) => m[1]),
    ]);
    // The palette slots are read through one template literal, so its four
    // keys are added by name below.
    expect(configSrc).toMatch(/`shader-color-\$\{slot\}`/);
    for (const slot of ['primary', 'secondary', 'accent', 'bg']) {
      read.add(`shader-color-${slot}`);
    }
    // The walk reached the builders: preset, palette flag, and survivors' params.
    expect(read).toContain('shader-preset');
    expect(read).toContain('shader-use-custom-colors');
    expect(read).toContain('shader-flow-curl');
    expect(read.size).toBeGreaterThan(80);
    const missing = [...read].filter((key) => !BRAND_PREFIX_KEYS.has(key));
    expect(missing).toEqual([]);
  });

  it('skips the retired hero-hide-* keys', () => {
    const result = tokenOverridesToCssVars({
      'hero-hide-title': '1',
      'hero-hide-logo': '1',
      'hero-hide-description': '1',
      'hero-hide-pills': '1',
      'hero-hide-stats': '1',
    });

    expect(result['--color-hero-hide-title']).toBeUndefined();
    expect(result['--color-hero-hide-logo']).toBeUndefined();
    expect(result['--color-hero-hide-description']).toBeUndefined();
    expect(result['--color-hero-hide-pills']).toBeUndefined();
    expect(result['--color-hero-hide-stats']).toBeUndefined();
    expect(Object.keys(result)).toHaveLength(0);
  });

  it('skips the retired hero-logo-scale and hero-opt-* keys', () => {
    expect(
      tokenOverridesToCssVars({
        'hero-logo-scale': '1.2',
        'hero-opt-purpose': 'consume',
        'hero-opt-comp': 'showreel',
      })
    ).toEqual({});
    expect(
      darkTokenOverridesToCssVars({
        'hero-logo-scale': '1.2',
        'hero-opt-lead': 'logo',
      })
    ).toEqual({});
  });

  it('mixed input: emits brand/color tokens, skips hero-hide-*', () => {
    const result = tokenOverridesToCssVars({
      'shader-preset': 'ether',
      'hero-hide-stats': '1',
      'glass-tint': '#abc',
    });

    expect(result['--brand-shader-preset']).toBe('ether');
    expect(result['--brand-glass-tint']).toBe('#abc');
    expect(result['--color-hero-hide-stats']).toBeUndefined();
    // Only the two non-skipped keys are emitted.
    expect(Object.keys(result)).toHaveLength(2);
  });

  // The landing's topic-selector style (Codex-8swlj.2), retired with its
  // control: it paints no `--color-topics-style`, light or dark.
  it('skips topics-* keys, light and dark', () => {
    const stored = {
      'topics-style': 'windows',
      'text-secondary': '#555555',
    };
    expect(tokenOverridesToCssVars(stored)).toEqual({
      '--color-text-secondary': '#555555',
    });
    expect(darkTokenOverridesToCssVars(stored)).toEqual({
      '--color-text-secondary-dark': '#555555',
    });
    expect(
      tokenOverrideStyle({ 'topics-style': 'channels' }, {})
    ).toBeUndefined();
  });

  // Codex-7104r: the card style and its dials are read by
  // $lib/card-styles/resolve.ts (whitelisted, clamped) and written on each
  // card, never painted raw on the layout, light or dark. `card-hover-scale`
  // is a real brand token and still paints.
  it('skips card-style and card-dial-* keys, but not every card-* key', () => {
    const stored = {
      'card-style': 'glass-sheet',
      'card-dial-glass-sheet-glass-opacity': '80',
      'card-hover-scale': '1.02',
    };
    expect(tokenOverridesToCssVars(stored)).toEqual({
      '--brand-card-hover-scale': '1.02',
    });
    expect(darkTokenOverridesToCssVars(stored)).toEqual({
      '--brand-card-hover-scale-dark': '1.02',
    });
    expect(
      tokenOverrideStyle(
        { 'card-style': 'cinema', 'card-dial-cinema-scrim-depth': '90' },
        {}
      )
    ).toBeUndefined();
  });

  // Codex-4mxee.12.3: what the org mainly makes and what its Front opens
  // with are read by the Front (`$lib/front/front-model` focusAndLead),
  // never painted on the layout.
  it('skips the Front focus and lead keys', () => {
    const stored = {
      'org-focus': 'watch',
      'front-lead': 'work',
      'glass-tint': '0.4',
    };
    expect(Object.keys(tokenOverridesToCssVars(stored))).toEqual([
      '--brand-glass-tint',
    ]);
    expect(Object.keys(darkTokenOverridesToCssVars(stored))).toEqual([
      '--brand-glass-tint-dark',
    ]);
  });

  it('skips null and undefined values', () => {
    const result = tokenOverridesToCssVars({
      'shader-preset': null,
      'glass-tint': undefined,
      'shader-intensity': '0.8',
    });

    expect(result['--brand-shader-preset']).toBeUndefined();
    expect(result['--brand-glass-tint']).toBeUndefined();
    expect(result['--brand-shader-intensity']).toBe('0.8');
  });
});

/**
 * Codex-wwedk: dark-theme tokenOverrides emit alongside their light
 * counterparts as `${prop}-dark`. CSS gates in org-brand.css read them
 * via fallback chains so an absent dark value gracefully inherits light.
 */
describe('darkTokenOverridesToCssVars', () => {
  it('suffixes --brand-* keys with -dark for BRAND_PREFIX_KEYS', () => {
    const result = darkTokenOverridesToCssVars({
      'shader-preset': 'ink',
      'glass-tint': '#000000',
    });

    expect(result['--brand-shader-preset-dark']).toBe('ink');
    expect(result['--brand-glass-tint-dark']).toBe('#000000');
    // Light keys MUST NOT be emitted.
    expect(result['--brand-shader-preset']).toBeUndefined();
    expect(result['--brand-glass-tint']).toBeUndefined();
  });

  it('suffixes --color-* keys with -dark for non-BRAND_PREFIX_KEYS', () => {
    const result = darkTokenOverridesToCssVars({
      'surface-secondary': '#0a0a0a',
    });

    expect(result['--color-surface-secondary-dark']).toBe('#0a0a0a');
    expect(result['--color-surface-secondary']).toBeUndefined();
  });

  it('skips the retired hero-hide-* keys', () => {
    const result = darkTokenOverridesToCssVars({
      'hero-hide-title': '1',
      'hero-hide-stats': '1',
    });

    expect(Object.keys(result)).toHaveLength(0);
  });

  it('skips null and undefined values', () => {
    const result = darkTokenOverridesToCssVars({
      'shader-preset': null,
      'glass-tint': undefined,
      'shader-intensity': '0.5',
    });

    expect(result['--brand-shader-preset-dark']).toBeUndefined();
    expect(result['--brand-glass-tint-dark']).toBeUndefined();
    expect(result['--brand-shader-intensity-dark']).toBe('0.5');
  });

  it('emits a parallel set when paired with light overrides', () => {
    const light = tokenOverridesToCssVars({ 'shader-preset': 'ether' });
    const dark = darkTokenOverridesToCssVars({ 'shader-preset': 'ink' });

    // Both are emitted independently — together the org layout exposes
    // `--brand-shader-preset` (light) AND `--brand-shader-preset-dark`,
    // and the dark CSS gate uses the dark variant.
    expect(light['--brand-shader-preset']).toBe('ether');
    expect(dark['--brand-shader-preset-dark']).toBe('ink');
  });

  // Codex-rsk0y: dark font-family values MUST be single-quoted. A bare name
  // with a numeric token (e.g. "Source Sans 3") is an INVALID unquoted CSS
  // identifier, so `font-family: Source Sans 3` is dropped and the browser
  // silently falls back to the light font. The light path already quotes via
  // CSS_VAR_MAPPINGS; the dark path must match.
  it('quotes dark font-family emit (numeric family name)', () => {
    const result = darkTokenOverridesToCssVars({
      'font-body': 'Source Sans 3',
    });

    expect(result['--brand-font-body-dark']).toBe(
      "'Source Sans 3', 'Source Sans 3-fallback'"
    );
  });

  it('quotes both dark font override keys', () => {
    const result = darkTokenOverridesToCssVars({
      'font-body': 'Source Sans 3',
      'font-heading': 'DM Sans',
    });

    expect(result['--brand-font-body-dark']).toBe(
      "'Source Sans 3', 'Source Sans 3-fallback'"
    );
    expect(result['--brand-font-heading-dark']).toBe(
      "'DM Sans', 'DM Sans-fallback'"
    );
  });

  it('does NOT quote non-font dark overrides (guard against over-quoting)', () => {
    const result = darkTokenOverridesToCssVars({
      'shader-preset': 'ink',
      'surface-secondary': '#0a0a0a',
    });

    // Presets and colours stay raw — only font families are quoted.
    expect(result['--brand-shader-preset-dark']).toBe('ink');
    expect(result['--color-surface-secondary-dark']).toBe('#0a0a0a');
  });
});

describe('tokenOverrideStyle', () => {
  it('joins the light and dark mappings into one inline style', () => {
    expect(
      tokenOverrideStyle(
        { 'heading-color': '#A62B0C' },
        { 'surface-secondary': '#0a0a0a' }
      )
    ).toBe(
      '--brand-heading-color: #A62B0C; --color-surface-secondary-dark: #0a0a0a'
    );
  });

  it('is undefined when neither theme emits a property', () => {
    expect(tokenOverrideStyle(null, null)).toBeUndefined();
    expect(tokenOverrideStyle({ 'hero-hide-title': '' }, {})).toBeUndefined();
  });
});

/**
 * Codex-eb00a.7: the emitted --brand-font-body/-heading value must be the BARE
 * family name. org-brand.css redeclares `--font-sans` as
 * `var(--brand-font-body, 'Inter'), 'Inter-fallback', …`, so appending
 * `var(--font-sans)` here forms a --brand-font-body ↔ --font-sans cycle that
 * invalidates both → `font-family: var(--font-sans)` falls back to the inherited
 * font and the brand font never applies. These guard every emitter that could
 * reintroduce the cycle (save injection + live preview).
 */
describe('brand fonts do not self-reference --font-sans (no CSS var cycle)', () => {
  const baseState: BrandEditorState = {
    primaryColor: '#3355ff',
    secondaryColor: null,
    accentColor: null,
    backgroundColor: null,
    fontBody: null,
    fontHeading: null,
    radius: 0.5,
    density: 1,
    logoUrl: null,
    tokenOverrides: {},
    darkOverrides: null,
    darkTokenOverrides: null,
  };

  function makeOrgLayout(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'org-layout';
    document.body.appendChild(el);
    return el;
  }

  afterEach(() => {
    for (const el of document.querySelectorAll('.org-layout')) el.remove();
  });

  it('injectBrandVars emits bare family names (save path)', () => {
    const el = makeOrgLayout();
    injectBrandVars({ ...baseState, fontBody: 'Lora', fontHeading: 'Poppins' });

    expect(el.style.getPropertyValue('--brand-font-body')).toBe(
      "'Lora', 'Lora-fallback'"
    );
    expect(el.style.getPropertyValue('--brand-font-heading')).toBe(
      "'Poppins', 'Poppins-fallback'"
    );
    expect(el.style.getPropertyValue('--brand-font-body')).not.toContain(
      'var(--font-sans)'
    );
  });

  it('injectBrandVars quotes a numeric light family name (Source Sans 3)', () => {
    const el = makeOrgLayout();
    injectBrandVars({ ...baseState, fontBody: 'Source Sans 3' });

    // A numeric token is invalid unquoted; the single-quoted form is required.
    expect(el.style.getPropertyValue('--brand-font-body')).toBe(
      "'Source Sans 3', 'Source Sans 3-fallback'"
    );
  });

  it('previewFont emits a bare family name (hover-preview path)', () => {
    const el = makeOrgLayout();
    previewFont('body', 'Playfair Display');

    expect(el.style.getPropertyValue('--brand-font-body')).toBe(
      "'Playfair Display', 'Playfair Display-fallback'"
    );
    expect(el.style.getPropertyValue('--brand-font-body')).not.toContain(
      'var(--font-sans)'
    );
  });

  // Codex-q01h8: a preview puts back what it found, never the picker's value.
  it('endFontPreview puts back the family the layout had, after several hovers', () => {
    const el = makeOrgLayout();
    el.style.setProperty('--brand-font-heading', "'Lobster'");
    previewFont('heading', 'Space Grotesk');
    previewFont('heading', 'Syne');
    endFontPreview('heading');

    expect(el.style.getPropertyValue('--brand-font-heading')).toBe("'Lobster'");
  });

  it('endFontPreview removes a preview the layout had no family under', () => {
    const el = makeOrgLayout();
    previewFont('body', 'Syne');
    endFontPreview('body');

    expect(el.style.getPropertyValue('--brand-font-body')).toBe('');
  });

  it('endFontPreview with no preview leaves the layout font alone', () => {
    const el = makeOrgLayout();
    el.style.setProperty('--brand-font-body', "'Lobster'");
    endFontPreview('body');

    expect(el.style.getPropertyValue('--brand-font-body')).toBe("'Lobster'");
  });

  it('endFontPreview keeps a family written since the preview, e.g. the pick', () => {
    const el = makeOrgLayout();
    el.style.setProperty('--brand-font-body', "'Lobster'");
    previewFont('body', 'Syne');
    el.style.setProperty('--brand-font-body', "'Pacifico'");
    endFontPreview('body');

    expect(el.style.getPropertyValue('--brand-font-body')).toBe("'Pacifico'");
  });

  it('endFontPreview keeps a family written between two hovers', () => {
    const el = makeOrgLayout();
    el.style.setProperty('--brand-font-body', "'Lobster'");
    previewFont('body', 'Syne');
    el.style.setProperty('--brand-font-body', "'Pacifico'");
    previewFont('body', 'Space Grotesk');
    endFontPreview('body');

    expect(el.style.getPropertyValue('--brand-font-body')).toBe("'Pacifico'");
  });
});

/**
 * The org layout binds its brand inputs with `style:`, which Svelte re-sets
 * only when a value changes, and clears the token overrides right after
 * hydration. An input the clear removes stays gone until reload: the ground
 * numbers did, so every org page nudged against the platform's (Codex-mik4h).
 */
describe('the token overrides and the preview keep what the org layout binds', () => {
  const previewState: BrandEditorState = {
    primaryColor: '#3355ff',
    secondaryColor: null,
    accentColor: null,
    backgroundColor: null,
    fontBody: null,
    fontHeading: null,
    radius: 0.5,
    density: 1,
    logoUrl: null,
    tokenOverrides: {},
    darkOverrides: null,
    darkTokenOverrides: null,
  };

  afterEach(() => {
    for (const el of document.querySelectorAll('.org-layout')) el.remove();
  });

  function orgLayout(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'org-layout';
    el.style.setProperty('--brand-shader-logo-url', 'url(logo.svg)');
    document.body.appendChild(el);
    return el;
  }

  const layout = readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../routes/_org/[slug]/+layout.svelte'
    ),
    'utf8'
  );
  const bound = [...layout.matchAll(/style:(--[\w-]+)=/g)].map(
    ([, prop]) => prop
  );

  it('keeps every bound input, the ground numbers among them, and clears the overrides', () => {
    expect(bound).toEqual(
      expect.arrayContaining([
        '--brand-bg',
        '--brand-bg-dark',
        '--brand-ground-y',
        '--brand-ground-dark-y',
        '--brand-shader-logo-url',
      ])
    );
    const el = document.createElement('div');
    for (const prop of bound) el.style.setProperty(prop, '1');
    el.style.setProperty('--color-interactive', '#2563eb');
    el.style.setProperty('--brand-glass-tint', '#abc');

    clearTokenOverrides(el);

    expect(bound.filter((prop) => !el.style.getPropertyValue(prop))).toEqual(
      []
    );
    expect(el.style.getPropertyValue('--color-interactive')).toBe('');
    expect(el.style.getPropertyValue('--brand-glass-tint')).toBe('');
  });

  // Codex-q01h8: the preview's sweep, and a light override, wrote them too.
  it('injectBrandVars keeps the logo, which it never writes', () => {
    const el = orgLayout();
    injectBrandVars(previewState);

    expect(el.style.getPropertyValue('--brand-shader-logo-url')).toBe(
      'url(logo.svg)'
    );
  });

  it('a light override writes no bound input, while other keys still emit', () => {
    const overrides = Object.fromEntries(
      bound.map((prop) => [prop.replace(/^--brand-/, ''), 'override'])
    );
    const emitted = tokenOverridesToCssVars({
      ...overrides,
      'shadow-scale': '2',
    });

    expect(bound.filter((prop) => prop in emitted)).toEqual([]);
    expect(emitted['--brand-shadow-scale']).toBe('2');
  });

  it('nor does one in the preview: the field and the layout keep theirs', () => {
    const el = orgLayout();
    injectBrandVars({
      ...previewState,
      fontBody: 'Lobster',
      tokenOverrides: {
        'font-body': 'Pacifico',
        'shader-logo-url': 'url(other.svg)',
      },
    });

    expect(el.style.getPropertyValue('--brand-font-body')).toContain('Lobster');
    expect(el.style.getPropertyValue('--brand-shader-logo-url')).toBe(
      'url(logo.svg)'
    );
  });
});

// Codex-q01h8: leaving the brand studio stripped the org layout's brand vars
// until a reload. Svelte re-sets a `style:` directive only when its value
// changes, so the layout writes its inputs back itself when the editor closes.
describe('applyLayoutBrandInputs writes the layout back after the editor', () => {
  const saved: BrandEditorState = {
    primaryColor: '#2563EB',
    secondaryColor: null,
    accentColor: null,
    backgroundColor: null,
    fontBody: null,
    fontHeading: null,
    radius: 0.5,
    density: 1,
    logoUrl: null,
    tokenOverrides: {},
    darkOverrides: null,
    darkTokenOverrides: null,
  };
  // What the layout binds for an org with a background and no fine-tune
  // overrides: the case that lost its brand.
  const inputs = {
    '--brand-color': '#2563EB',
    '--brand-bg': '#F5F0E8',
    '--brand-density': '1',
    '--brand-radius': '0.5rem',
    '--brand-secondary': undefined,
  };
  const attributes = { 'data-org-brand': true, 'data-org-bg': true };

  afterEach(() => {
    for (const el of document.querySelectorAll('.org-layout')) el.remove();
  });

  function renderedLayout(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'org-layout';
    for (const [prop, value] of Object.entries(inputs)) {
      if (value !== undefined) el.style.setProperty(prop, value);
    }
    el.setAttribute('data-org-brand', '');
    el.setAttribute('data-org-bg', '');
    document.body.appendChild(el);
    return el;
  }

  it('restores every input and attribute the preview and the close took away', () => {
    const el = renderedLayout();
    // A preview with a background the nudge cannot measure drops data-org-bg.
    injectBrandVars({
      ...saved,
      backgroundColor: 'rgb(30 30 46)',
      secondaryColor: '#123456',
    });
    expect(el.hasAttribute('data-org-bg')).toBe(false);
    clearBrandVars();
    expect(el.style.getPropertyValue('--brand-color')).toBe('');
    expect(el.style.getPropertyValue('--brand-radius')).toBe('');

    applyLayoutBrandInputs(el, inputs, attributes);

    expect(el.style.getPropertyValue('--brand-color')).toBe('#2563EB');
    expect(el.style.getPropertyValue('--brand-bg')).toBe('#F5F0E8');
    expect(el.style.getPropertyValue('--brand-density')).toBe('1');
    expect(el.style.getPropertyValue('--brand-radius')).toBe('0.5rem');
    expect(el.hasAttribute('data-org-brand')).toBe(true);
    expect(el.hasAttribute('data-org-bg')).toBe(true);
  });

  it('removes an input the layout no longer binds, and an attribute it turns off', () => {
    const el = renderedLayout();
    el.style.setProperty('--brand-secondary', '#123456');

    applyLayoutBrandInputs(el, inputs, { ...attributes, 'data-org-bg': false });

    expect(el.style.getPropertyValue('--brand-secondary')).toBe('');
    expect(el.hasAttribute('data-org-bg')).toBe(false);
  });
});

// Owner, Codex-mik4h: "Ignore it, like On Brand". The editor paints only a
// background the nudge can measure, as the layouts do.
describe('injectBrandVars paints only a background it can measure', () => {
  const state: BrandEditorState = {
    primaryColor: '#3355ff',
    secondaryColor: null,
    accentColor: null,
    backgroundColor: null,
    fontBody: null,
    fontHeading: null,
    radius: 0.5,
    density: 1,
    logoUrl: null,
    tokenOverrides: {},
    darkOverrides: null,
    darkTokenOverrides: null,
  };

  afterEach(() => {
    for (const el of document.querySelectorAll('.org-layout')) el.remove();
  });

  function layout(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'org-layout';
    document.body.appendChild(el);
    return el;
  }

  it('ignores a light background in a form it cannot measure', () => {
    const el = layout();
    injectBrandVars({ ...state, backgroundColor: 'rgb(30 30 46)' });

    expect(el.hasAttribute('data-org-bg')).toBe(false);
    expect(el.style.getPropertyValue('--brand-bg')).toBe('');
    expect(el.style.getPropertyValue('--brand-ground-y')).toBe('');
    expect(el.style.getPropertyValue('--brand-color')).toBe('#3355ff');
  });

  it('drops a dark background it cannot measure, so dark paints the one made from the light one', () => {
    const el = layout();
    injectBrandVars({
      ...state,
      backgroundColor: '#ffffff',
      darkOverrides: { backgroundColor: 'rgb(20 20 20)' },
    });

    expect(el.hasAttribute('data-org-bg')).toBe(true);
    expect(el.style.getPropertyValue('--brand-bg')).toBe('#ffffff');
    expect(el.style.getPropertyValue('--brand-bg-dark')).toBe(
      madeDarkGround('#ffffff')
    );
    expect(el.style.getPropertyValue('--brand-ground-dark-y')).toBe(
      groundLuminance(madeDarkGround('#ffffff'), 'dark')
    );
  });

  // Owner, Codex-mik4h: "Same rule as backgrounds". A dark brand colour the
  // chip bound cannot hold is not painted, so dark reads the light brand.
  it('drops a dark brand colour that is not a hex, so dark reads the light one', () => {
    const el = layout();
    injectBrandVars({
      ...state,
      darkOverrides: {
        primaryColor: 'oklch(0.6 0.4 0)',
        secondaryColor: 'color(display-p3 1 0 0.4)',
        accentColor: ' #aabbcc ',
      },
    });

    expect(el.style.getPropertyValue('--brand-color-dark')).toBe('');
    expect(el.style.getPropertyValue('--brand-secondary-dark')).toBe('');
    expect(el.style.getPropertyValue('--brand-accent-dark')).toBe('#aabbcc');
  });
});

// Round B3, decision 2 (Codex-4mxee.2.3): with no dark ground saved, the
// dark theme paints one made from the light ground, same hue, much darker;
// a saved one is painted as it is. The org layout writes the same on the
// server (routes/_org/[slug]/__tests__/layout-dark-ground.test.ts).
describe('injectBrandVars writes the dark ground', () => {
  const state: BrandEditorState = {
    primaryColor: '#3355ff',
    secondaryColor: null,
    accentColor: null,
    backgroundColor: '#F6EFE6',
    fontBody: null,
    fontHeading: null,
    radius: 0.5,
    density: 1,
    logoUrl: null,
    tokenOverrides: {},
    darkOverrides: null,
    darkTokenOverrides: null,
  };

  afterEach(() => {
    for (const el of document.querySelectorAll('.org-layout')) el.remove();
  });

  function inject(next: BrandEditorState): HTMLElement {
    const el = document.createElement('div');
    el.className = 'org-layout';
    document.body.appendChild(el);
    injectBrandVars(next);
    return el;
  }

  it('made from the light ground when none is saved', () => {
    const el = inject(state);
    const made = madeDarkGround('#F6EFE6');

    expect(made).toBeDefined();
    expect(made).not.toBe('#F6EFE6');
    expect(el.style.getPropertyValue('--brand-bg-dark')).toBe(made);
    // The dark links and focus colours are nudged against the ground painted.
    expect(el.style.getPropertyValue('--brand-ground-dark-y')).toBe(
      groundLuminance(made, 'dark')
    );
  });

  it('the saved one when it is', () => {
    const el = inject({
      ...state,
      darkOverrides: { backgroundColor: '#102030' },
    });

    expect(el.style.getPropertyValue('--brand-bg-dark')).toBe('#102030');
    expect(el.style.getPropertyValue('--brand-ground-dark-y')).toBe(
      groundLuminance('#102030', 'dark')
    );
  });

  it('none when the org paints no ground of its own', () => {
    const el = inject({ ...state, backgroundColor: null });

    expect(el.hasAttribute('data-org-bg')).toBe(false);
    expect(el.style.getPropertyValue('--brand-bg-dark')).toBe('');
  });

  it('follows the light ground as it is edited, until one is saved', () => {
    const el = inject(state);
    injectBrandVars({ ...state, backgroundColor: '#DCEBFF' });

    expect(el.style.getPropertyValue('--brand-bg-dark')).toBe(
      madeDarkGround('#DCEBFF')
    );
  });
});

describe('injectBrandVars paints the canonical hex', () => {
  afterEach(() => {
    for (const el of document.querySelectorAll('.org-layout')) el.remove();
  });

  it('trims a padded background and measures the ground from what it paints', () => {
    const el = document.createElement('div');
    el.className = 'org-layout';
    document.body.appendChild(el);
    injectBrandVars({
      primaryColor: '#3355ff',
      secondaryColor: null,
      accentColor: null,
      backgroundColor: '#ffffff',
      fontBody: null,
      fontHeading: null,
      radius: 0.5,
      density: 1,
      logoUrl: null,
      tokenOverrides: {},
      darkOverrides: { backgroundColor: ' #000000 ' },
      darkTokenOverrides: null,
    });

    expect(el.style.getPropertyValue('--brand-bg-dark')).toBe('#000000');
    // Measured from the trimmed black, not borrowed from the light white.
    expect(el.style.getPropertyValue('--brand-ground-dark-y')).toBe(
      groundLuminance('#000000', 'dark')
    );
  });
});

describe('an override that would leave its own declaration (Codex-403d3)', () => {
  // An org admin's saved JSON, as it might be stored before the save schema
  // checked it: entries that would add declarations of their own, fetch an
  // image, or swallow the entries after them, and one an editor control
  // really writes.
  const CRAFTED = {
    'heading-color': 'red; position: fixed; inset: 0',
    'x: 1; position': 'red',
    'shadow-color': 'url(https://evil.example/x.png)',
    surface: 'image-set("https://pub-a.r2.dev/p.png" 1x)',
    'glass-tint': "'unclosed",
    'shader-preset': 'haze',
  };
  const SAFE = { 'shader-preset': 'haze' };

  it('the light mapper drops it and keeps the rest', () => {
    expect(tokenOverridesToCssVars(CRAFTED)).toEqual(
      tokenOverridesToCssVars(SAFE)
    );
    expect(Object.keys(tokenOverridesToCssVars(SAFE))).toHaveLength(1);
  });

  it('the dark mapper drops it, and the logo key ShaderHero would fetch', () => {
    expect(
      darkTokenOverridesToCssVars({
        ...CRAFTED,
        'font-body': 'Inter"; position: fixed',
        'shader-logo-url': 'https://pub-a.r2.dev/l.svg',
      })
    ).toEqual(darkTokenOverridesToCssVars(SAFE));
  });

  it('keeps a dark family the save kept, though quoting takes it past 200', () => {
    // 199 characters with a space: the save keeps it, and quoting adds two.
    const family = `${'A'.repeat(197)} B`;
    const emitted = Object.values(
      darkTokenOverridesToCssVars({ 'font-body': family })
    );
    // quoteFamily quotes with single quotes here.
    expect(emitted).toEqual([`'${family}'`]);
    expect(emitted[0]?.length).toBeGreaterThan(200);
  });

  it('refuses what the save refuses: a quoted family and an over-long key', () => {
    // Both are refused by the save's rule, so neither may render: a family
    // with quotes would leave its quoted name open, and a key over 64
    // characters would render here yet be dropped by the editor's load.
    const longKey = `k-${'a'.repeat(63)}`;
    expect(
      darkTokenOverridesToCssVars({
        'font-body': 'a"b\'c"d',
        [longKey]: 'red',
        ...SAFE,
      })
    ).toEqual(darkTokenOverridesToCssVars(SAFE));
    expect(tokenOverridesToCssVars({ [longKey]: 'red', ...SAFE })).toEqual(
      tokenOverridesToCssVars(SAFE)
    );
  });

  it('renders a stored number in its plain form, and skips any other non-text', () => {
    const number = tokenOverridesToCssVars({ 'text-scale': 1.2 });
    expect(number).toEqual(tokenOverridesToCssVars({ 'text-scale': '1.2' }));
    expect(Object.keys(number)).toHaveLength(1);
    const odd = {
      'font-body': true,
      'text-scale': { nested: 1 },
      'heading-weight': Number.NaN,
    };
    expect(darkTokenOverridesToCssVars(odd)).toEqual({});
    expect(tokenOverridesToCssVars(odd)).toEqual({});
  });

  it('renders nothing from stored JSON that is not an object', () => {
    // The layouts' parse hands on any JSON; a string or an array has keys
    // too, which the save and the editor's load refuse.
    for (const stored of [['red'], 'abc']) {
      expect(tokenOverridesToCssVars(stored as never)).toEqual({});
      expect(darkTokenOverridesToCssVars(stored as never)).toEqual({});
    }
  });

  it('renders at most the entries the brand editor keeps on load', () => {
    const map = Object.fromEntries(
      Array.from({ length: TOKEN_OVERRIDE_MAX_ENTRIES + 1 }, (_, i) => [
        `key-${i}`,
        'red',
      ])
    );
    const out = tokenOverridesToCssVars(map);
    expect(Object.keys(out)).toHaveLength(TOKEN_OVERRIDE_MAX_ENTRIES);
    expect(out).not.toHaveProperty(`--color-key-${TOKEN_OVERRIDE_MAX_ENTRIES}`);
  });

  it('the server-rendered style carries no declaration but its own', () => {
    const style = tokenOverrideStyle(CRAFTED, {
      'heading-color': 'blue; scale: 3',
    });
    expect(style).toBe(tokenOverrideStyle(SAFE, null));
    expect(style?.split(';')).toHaveLength(1);
  });

  it('an unclosed quote no longer swallows the entries after it', () => {
    expect(
      tokenOverrideStyle(
        { 'glass-tint': "'unclosed", 'heading-color': '#E11D48' },
        null
      )
    ).toBe(tokenOverrideStyle({ 'heading-color': '#E11D48' }, null));
  });
});
