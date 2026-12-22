/**
 * The brand editor's shadow strength and colour reach the org's shadows
 * (Codex-hz5du).
 *
 * The scale (`--shadow-xs` … `--shadow-xl`) was composed on `:root` only, so
 * the org's `--shadow-strength` / `--shadow-color` (`org-brand.css`) changed
 * nothing. It is composed under each org's scope now (`shadows.css`).
 * of-blood-and-bones' seed sets shadow-scale 0.5 and no colour: its shadows
 * keep the theme's colour at half each layer's WHOLE opacity (owner, D19:
 * "Scale the whole shadow (Recommended)"): light 10% / 5% → 5% / 2.5%, dark
 * 34% / 29% → 17% / 14.5%. studio-beta sets no shadow at all, and the
 * platform has no org: both draw exactly the platform's shadows, in either
 * theme.
 *
 * Measured with probes (`box-shadow: var(--shadow-*)`) inside the org's main
 * and on `body`, outside any org scope, and on what paints them: explore's
 * cards, on an org that wears the platform's own (studio-alpha, scale 0.9),
 * and the page kit's floating call to action, parked with the kit's public
 * page (`parkedUntilKitDecision`).
 */

import { type Browser, expect, type Page, test } from '@playwright/test';
import { parkedUntilKitDecision } from '../helpers/journeys';

type Theme = 'light' | 'dark';

/** The platform's computed shadows, before and after this change. */
const PLATFORM: Record<Theme, { md: string; xl: string }> = {
  light: {
    md: 'rgba(37, 38, 39, 0.1) 0px 1px 3px 0px, rgba(37, 38, 39, 0.05) 0px 4px 6px -1px',
    xl: 'rgba(37, 38, 39, 0.1) 0px 1px 4px 0px, rgba(37, 38, 39, 0.05) 0px 16px 30px -4px',
  },
  dark: {
    md: 'rgba(3, 4, 7, 0.34) 0px 1px 3px 0px, rgba(3, 4, 7, 0.29) 0px 4px 6px -1px',
    xl: 'rgba(3, 4, 7, 0.34) 0px 1px 4px 0px, rgba(3, 4, 7, 0.29) 0px 16px 30px -4px',
  },
};
/** Each seeded org's shadow scale: every layer's platform opacity times it (D19). */
const SEED_SCALES = { 'of-blood-and-bones': 0.5, 'studio-alpha': 0.9 };

async function open(
  browser: Browser,
  url: string,
  theme: Theme
): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: theme,
  });
  await context.addCookies([
    { name: 'theme', value: theme, url: new URL(url).origin },
  ]);
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForLoadState('networkidle');
  return page;
}

/** The sales page's floating call to action: the dock's banner. */
const BANNER = '[role="region"][aria-label="Join this course"]';

/**
 * The banner exists only while the kit's `StickyCta` offers it: once the
 * hero has left the screen. Scroll there and wait for the visible one (the
 * phone dock stays mounted, hidden, with its own copy).
 */
async function showBanner(page: Page) {
  await page.evaluate(() => {
    const hero = document.querySelector('[data-lp-type="hero"]');
    if (!hero) throw new Error('no hero section');
    window.scrollTo({
      top: window.scrollY + hero.getBoundingClientRect().bottom + 1,
      behavior: 'instant',
    });
  });
  await page.locator(BANNER).filter({ visible: true }).waitFor();
}

/** Runs in the page: the scale inside the org's main and on body, and what
 * the page paints with it. */
function readShadows() {
  const probe = (host: Element, name: string) => {
    const el = document.createElement('div');
    el.style.cssText = `position:absolute;box-shadow:var(${name})`;
    host.appendChild(el);
    const value = getComputedStyle(el).boxShadow;
    el.remove();
    return value;
  };
  const main = document.querySelector('main#main-content, .org-main');
  const shadowOf = (sel: string) =>
    [...document.querySelectorAll<HTMLElement>(sel)].map(
      (el) => getComputedStyle(el).boxShadow
    );
  return {
    platform: {
      md: probe(document.body, '--shadow-md'),
      xl: probe(document.body, '--shadow-xl'),
    },
    org: main
      ? { md: probe(main, '--shadow-md'), xl: probe(main, '--shadow-xl') }
      : null,
    /** The org's `--shadow-lg`, which the banner's glass sits on. */
    orgLg: main ? probe(main, '--shadow-lg') : null,
    cards: shadowOf('.cc__thumb'),
    // `BANNER`, spelled out: this function runs in the page. Only the shown
    // copy; the hidden phone dock's is skipped.
    banner: [
      ...document.querySelectorAll<HTMLElement>(
        '[role="region"][aria-label="Join this course"]'
      ),
    ]
      .filter((el) => el.checkVisibility())
      .map((el) => getComputedStyle(el).boxShadow),
  };
}

const alphas = (shadow: string) =>
  [...shadow.matchAll(/rgba\([^)]*,\s*([\d.]+)\)/g)].map((m) => Number(m[1]));

const origin = (baseURL: string, org: string | null) => {
  const u = new URL(baseURL);
  return `${u.protocol}//${org ? `${org}.` : ''}${u.host}`;
};

for (const theme of ['light', 'dark'] as const) {
  for (const [org, scale] of Object.entries(SEED_SCALES))
    test(`${org} ${theme}: its shadows, and the platform's own cards, take the brand's scale`, async ({
      browser,
      baseURL,
    }) => {
      const page = await open(
        browser,
        `${origin(baseURL as string, org)}/explore`,
        theme
      );
      const read = await page.evaluate(readShadows);
      await page.context().close();
      const detail = JSON.stringify(read);
      // Nothing outside the org changes.
      expect(read.platform, detail).toEqual(PLATFORM[theme]);
      if (!read.org) throw new Error(`no org on the page: ${detail}`);
      for (const size of ['md', 'xl'] as const) {
        expect(read.org[size], detail).not.toBe(PLATFORM[theme][size]);
        const drawn = alphas(read.org[size]);
        const whole = alphas(PLATFORM[theme][size]);
        expect(drawn.length, detail).toBe(whole.length);
        // A computed alpha is stored in 8 bits, so it lands on a step of
        // 1/255 (0.025 is drawn as 6/255 = 0.0235): allow one step.
        for (const [n, a] of drawn.entries())
          expect(
            Math.abs(a - (whole[n] ?? 0) * scale),
            detail
          ).toBeLessThanOrEqual(1 / 255);
      }
      // of-blood-and-bones wears a card style with shadows of its own.
      if (org === 'of-blood-and-bones') return;
      expect(read.cards.length, detail).toBeGreaterThan(0);
      for (const card of read.cards) expect(card, detail).toBe(read.org.md);
    });

  test(`of-blood-and-bones ${theme}: the page kit's floating banner takes the brand's shadow scale`, async ({
    browser,
    baseURL,
  }) => {
    parkedUntilKitDecision();
    const page = await open(
      browser,
      `${origin(baseURL as string, 'of-blood-and-bones')}/journeys/return-to-the-shoreline`,
      theme
    );
    await showBanner(page);
    const read = await page.evaluate(readShadows);
    await page.context().close();
    const detail = JSON.stringify(read);
    // The banner's glass: a lit inner rim over the org's `--shadow-lg`.
    expect(read.banner.length, detail).toBe(1);
    for (const banner of read.banner)
      expect(banner.endsWith(`, ${read.orgLg}`), detail).toBe(true);
  });

  test(`studio-beta and the platform ${theme}: no shadow set, the platform's shadows exactly`, async ({
    browser,
    baseURL,
  }) => {
    for (const host of [
      origin(baseURL as string, 'studio-beta'),
      origin(baseURL as string, null),
    ]) {
      const page = await open(
        browser,
        `${host}${host.includes('studio-beta') ? '/explore' : '/'}`,
        theme
      );
      const read = await page.evaluate(readShadows);
      await page.context().close();
      const detail = `${host} ${JSON.stringify(read)}`;
      expect(read.platform, detail).toEqual(PLATFORM[theme]);
      if (read.org) expect(read.org, detail).toEqual(PLATFORM[theme]);
      for (const s of read.cards) expect(s, detail).toBe(PLATFORM[theme].md);
    }
  });
}
