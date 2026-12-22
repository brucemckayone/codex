/**
 * Journey / portal E2E helpers — fixtures, auth, and the TWO MEASUREMENT TRAPS
 * that make this surface lie to anyone who measures it naively.
 *
 * WHY THIS FILE EXISTS. Before it, the journey builder and the whole public
 * sales surface had ZERO browser coverage: 11 section types, 62 compositions,
 * 9 design axes, the inline canvas, the variant picker and the checkout funnel,
 * and not one Playwright spec matching `journey`, `data-jp-`, `jp-sec` or
 * `studio/journeys`. Every defect found on this surface was found by an agent
 * driving a browser by hand — four rounds of it. The traps below are the reason
 * that was so expensive, and they are encoded HERE rather than restated in each
 * spec so the next author cannot repeat them.
 *
 * The sell page now renders through the page kit (`$lib/page-builder/kit`,
 * Codex-61zsk), which has no scroll-armed reveals: the old opacity-0 trap and
 * its `forceRevealsIn()` went with the legacy renderer's `reveal.ts`. The studio
 * canvas parity spec went with the legacy canvas; its rewrite for the new editor
 * is Codex-61zsk.15.
 *
 * ── TRAP 1 · THE ORG OWNER NEVER SEES THEIR OWN SELL PAGE ─────────────────────
 * An entitled viewer (and the org owner always is) is redirected off
 * `/journeys/<slug>` to `/journeys/<slug>/dashboard`. A spec that signs in to
 * use the builder and then measures "the public page" is measuring the
 * DASHBOARD. Worse, `?preview=1` bypasses the REDIRECT but not the CTA
 * resolution, so an owner's preview shows "Go to your dashboard" where a
 * visitor sees "Begin". Measure a visitor's CTA SIGNED OUT, or from an org you
 * are not a member of. {@link expectSellPageRendered} fails loudly rather than
 * silently measuring the wrong page.
 *
 * ── TRAP 2 · A 200 DOES NOT PROVE THE PAGE RENDERED ───────────────────────────
 * A load-thrown 404 here used to return HTTP 200: `@sveltejs/kit@2.55.0`'s
 * streaming `Response` dropped the status (Codex-nqop3, upstream). That is
 * fixed by `patches/@sveltejs__kit@2.55.0.patch` and guarded by
 * `org-error-status.spec.ts`, so a status is evidence again. But a 200 is only
 * evidence that something rendered: the entitlement redirect above ends on a
 * 200 too. Assert the rendered title and section count.
 */

import { expect, type Page, test } from '@playwright/test';
import { orgUrl } from './origin';

// Moved to origin.ts (the suite's one origin helper); re-exported here so
// existing imports keep working.
export { orgUrl };

/**
 * The platform's generic meta description, emitted by the ROOT layout as the
 * fallback for any route that publishes no `pageMeta`. A journey page must never
 * be described by it: before O32's fix the layout and the page BOTH emitted a
 * `<meta name="description">`, the layout's came first, and a parser takes the
 * first value — so every journey page's search snippet was the platform tagline.
 */
export const PLATFORM_META_DESCRIPTION =
  'Discover transformative content from independent creators';

export interface JourneyFixture {
  /** Org slug — also the subdomain the page is served from. */
  readonly org: string;
  /** `landing_pages.slug`, which is the key BOTH the sell page and the checkout resolve by. */
  readonly pageSlug: string;
  /** The org owner, who can open the builder for this page. */
  readonly owner: string;
  /**
   * Whether the course has a real way in (`deriveOfferPaths(...).length > 0`).
   * FIVE OF THE SEVEN SEEDED COURSES HAVE `price_cents IS NULL` — the
   * non-purchasable case is the MAJORITY case here, not an edge case, which is
   * why round 1's whole fix was about it.
   */
  readonly purchasable: boolean;
  /**
   * The STORED section types, in stored order — v2 kit ids since WP-9b
   * (`db:seed:portals` writes each page from its portal's own recipe), which
   * is also exactly what the kit renders as `data-lp-type`. Refresh with:
   *   psql -h db.localtest.me -p 5432 -U postgres -d main -At -c "select o.slug
   *     ||' '||lp.slug||' '||(select string_agg(s->>'type', ',' order by ord)
   *     from jsonb_array_elements(lp.sections) with ordinality t(s, ord))
   *     from landing_pages lp join organizations o on o.id=lp.organization_id
   *     where lp.deleted_at is null order by 1;"
   */
  readonly sections: readonly string[];
}

/**
 * The seven published portal pages `pnpm --filter @codex/database db:seed:portals`
 * leaves behind, verified live. NEVER run `pnpm db:seed` or `db:reset` to
 * refresh them — those TRUNCATE (Codex-bsbf8); `db:seed:portals` is INSERT-only
 * and idempotent.
 *
 * `studio-alpha` (#E11D48) vs `studio-beta` (#2563EB) is the brand-neutrality
 * pair; `of-blood-and-bones` is the fully-branded case (its own serif and
 * palette) and the only org with purchasable courses.
 */

/**
 * The v2 sections `db:seed:portals` writes for each seeded page, by page slug:
 * each portal opens from its own recipe (03 §8, `PortalSpec.recipe`), less the
 * testimonials, which the seed leaves out (no live testimonials behind them).
 * Mirrors `RECIPES` in `packages/database/scripts/seed-portals.ts`: a section
 * added to a recipe there is added here in the same change.
 */
const SEEDED_SECTIONS = {
  // Cinematic · show
  'bone-deep': ['hero', 'gallery', 'text', 'pricing', 'cta'],
  // Quiet · short
  'tending-the-grief': ['hero', 'benefits', 'pricing', 'faq', 'cta'],
  // Studio · full
  'ancestral-threads': [
    'hero',
    // "What's inside", second in every full page (03 X63).
    'inside',
    'problem',
    'transformation',
    'benefits',
    'curriculum',
    'instructor',
    'pricing',
    'faq',
    'cta',
  ],
  // Path · journey (story `scroll` and curriculum `map` pinned)
  'return-to-the-shoreline': [
    'hero',
    'story',
    'curriculum',
    'instructor',
    'pricing',
    'cta',
  ],
} as const satisfies Record<string, readonly string[]>;

export const JOURNEY_FIXTURES: readonly JourneyFixture[] = [
  {
    org: 'of-blood-and-bones',
    pageSlug: 'ancestral-threads',
    owner: 'luzura@test.com',
    purchasable: true,
    sections: SEEDED_SECTIONS['ancestral-threads'],
  },
  {
    org: 'of-blood-and-bones',
    pageSlug: 'return-to-the-shoreline',
    owner: 'luzura@test.com',
    purchasable: true,
    sections: SEEDED_SECTIONS['return-to-the-shoreline'],
  },
  {
    org: 'of-blood-and-bones',
    pageSlug: 'bone-deep',
    owner: 'luzura@test.com',
    purchasable: false,
    sections: SEEDED_SECTIONS['bone-deep'],
  },
  {
    org: 'of-blood-and-bones',
    pageSlug: 'tending-the-grief',
    owner: 'luzura@test.com',
    purchasable: false,
    sections: SEEDED_SECTIONS['tending-the-grief'],
  },
  {
    org: 'studio-alpha',
    pageSlug: 'bone-deep',
    owner: 'creator@test.com',
    purchasable: false,
    sections: SEEDED_SECTIONS['bone-deep'],
  },
  {
    org: 'studio-alpha',
    pageSlug: 'tending-the-grief',
    owner: 'creator@test.com',
    purchasable: false,
    sections: SEEDED_SECTIONS['tending-the-grief'],
  },
  {
    org: 'studio-beta',
    pageSlug: 'bone-deep',
    owner: 'admin@test.com',
    purchasable: false,
    sections: SEEDED_SECTIONS['bone-deep'],
  },
];

/** The fixture for one org + page slug. Throws rather than returning undefined. */
export function journeyFixture(org: string, pageSlug: string): JourneyFixture {
  const found = JOURNEY_FIXTURES.find(
    (f) => f.org === org && f.pageSlug === pageSlug
  );
  if (!found) {
    throw new Error(
      `No journey fixture for ${org}/${pageSlug} — add it to JOURNEY_FIXTURES ` +
        'in apps/web/e2e/helpers/journeys.ts'
    );
  }
  return found;
}

/**
 * Parks a test that opens a portal's PUBLIC page to check the page kit's look.
 * That page is prototype H's now (Codex-4mxee.10.2, `PortalSalesPage`): it
 * draws the creator's sections as chapters, and the kit draws only in the
 * studio. Codex-ey65z decides what the kit's look controls are for; these
 * tests go or come back with it. Call it where the test would open the page.
 */
export function parkedUntilKitDecision(): void {
  test.fixme(
    true,
    'The public sales page is not drawn by the page kit since Codex-4mxee.10.2; parked until Codex-ey65z is decided'
  );
}

/**
 * The sales page's buttons work. Its quiet button and its list are drawn by
 * the server, so visible is not pressable: the mark is set on mount.
 */
export async function salesPageReady(page: Page): Promise<void> {
  await expect(page.locator('#pp[data-ready]')).toHaveCount(1, {
    timeout: 15_000,
  });
}

/** `orgUrl` bound to the spec's configured baseURL, for use inside a test. */
export function journeyUrl(
  baseUrl: string,
  fixture: JourneyFixture,
  surface: '' | '/checkout' | '/dashboard' = '',
  search = ''
): string {
  return orgUrl(
    baseUrl,
    fixture.org,
    `/journeys/${fixture.pageSlug}${surface}${search}`
  );
}

export interface JourneyHeadTags {
  readonly title: string;
  readonly descriptions: readonly string[];
  readonly canonicals: readonly string[];
  readonly ogTypes: readonly string[];
  readonly robots: readonly string[];
  readonly ogDescriptions: readonly string[];
  /** `Course.description` from the page's JSON-LD, or null when absent. */
  readonly jsonLdDescription: string | null;
  readonly sectionTypes: readonly string[];
}

/**
 * Read every head tag that has ever been duplicated on this surface — ALL of
 * them, not `querySelector`'s first match, because "exactly one" is the whole
 * assertion. `<svelte:head>` dedupes only `<title>`, so a page that set its own
 * `description` used to APPEND a second tag after the root layout's and lose to
 * it.
 *
 * `jsonLdDescription` is here so a spec can prove the surviving `description` is
 * the PAGE's own without hardcoding a course lede: the page derives both from one
 * `pageMeta.description`, so they agree only if the page's tag is the one that
 * survived. The root layout's generic fallback would not match.
 */
export async function readJourneyHead(page: Page): Promise<JourneyHeadTags> {
  return page.evaluate(() => {
    const contents = (selector: string): string[] =>
      [...document.querySelectorAll(selector)].map(
        (element) => element.getAttribute('content') ?? ''
      );
    let jsonLdDescription: string | null = null;
    for (const script of document.querySelectorAll(
      'script[type="application/ld+json"]'
    )) {
      try {
        const parsed = JSON.parse(script.textContent ?? '{}') as {
          '@type'?: string;
          description?: string;
        };
        if (parsed['@type'] === 'Course' && parsed.description) {
          jsonLdDescription = parsed.description;
        }
      } catch {
        // A malformed JSON-LD block is a finding for another spec, not a reason
        // to fail the head read.
      }
    }
    return {
      title: document.title,
      descriptions: contents('meta[name="description"]'),
      canonicals: [...document.querySelectorAll('link[rel="canonical"]')].map(
        (element) => element.getAttribute('href') ?? ''
      ),
      ogTypes: contents('meta[property="og:type"]'),
      robots: contents('meta[name="robots"]'),
      ogDescriptions: contents('meta[property="og:description"]'),
      jsonLdDescription,
      // The sales page's chapters (Codex-4mxee.10.2), each named by the
      // builder type it is drawn from (`data-kind`).
      sectionTypes: [
        ...document.querySelectorAll('#pp .pp-scroll > .pp-ch'),
      ].map((element) => (element as HTMLElement).dataset.kind ?? ''),
    };
  });
}

/**
 * The builder types the sales page draws a chapter for (prototype H's story,
 * Codex-4mxee.10.2): every other stored type stays in the builder and draws
 * nothing here. `preview` draws only with a reel attached, which no seeded
 * page has, so it is not expected; `video` is never a chapter (its film plays
 * from the first screen, H kit/portalpage.js:195).
 */
const CHAPTER_TYPES = new Set([
  'problem',
  'transformation',
  'curriculum',
  'benefits',
  'instructor',
  'testimonials',
  'faq',
]);

/**
 * The chapters a page's stored sections become, by builder type, with a run of
 * stage chapters counted once: the hero opens and the pricing closes wherever
 * they are stored; between them, the chapter types in stored order, each once;
 * and the stages always come (H's page always has its path), before the guide
 * or else last, when no curriculum section asks for them.
 */
function salesChaptersOf(sections: readonly string[]): string[] {
  const middle = [
    ...new Set(sections.filter((type) => CHAPTER_TYPES.has(type))),
  ];
  if (!middle.includes('curriculum')) {
    const guide = middle.indexOf('instructor');
    middle.splice(guide === -1 ? middle.length : guide, 0, 'curriculum');
  }
  return ['hero', ...middle, 'pricing'];
}

/**
 * Assert we are actually looking at a rendered SELL page — TRAPS 1 and 2
 * together.
 *
 * HTTP 200 is not evidence here (a load-thrown 404 also returns 200), and an
 * entitled viewer is redirected to `/dashboard` with no error at all. Both
 * failure modes produce a page that *looks* fine to a status check and has no
 * chapters. So: assert the URL is still the sell page and the stored sections
 * rendered as chapters, in order (`salesChaptersOf`).
 */
export async function expectSellPageRendered(
  page: Page,
  fixture: JourneyFixture
): Promise<void> {
  expect(
    new URL(page.url()).pathname,
    'redirected off the sell page — an entitled viewer (the org owner always is) ' +
      'goes to /dashboard; measure signed out or from an org you do not belong to'
  ).toBe(`/journeys/${fixture.pageSlug}`);

  // POLLED, not read once. Observed failing against a Vite DEV server on a
  // perfectly healthy page: a sibling edit anywhere in the module graph triggers
  // an HMR invalidation, and a read landing in that window sees an EMPTY
  // document and reports "no sections rendered" — which is indistinguishable
  // from the real defect this assertion exists to catch. Polling makes the two
  // distinguishable: a real empty render stays empty for the whole budget.
  await expect
    .poll(
      () =>
        // Each chapter names the builder type it is drawn from (`data-kind`);
        // a run of stages is one curriculum. The kit's `data-lp-type` is the
        // studio canvas's now: the public page is the sales page
        // (Codex-4mxee.10.2), drawn from the same stored sections.
        page.evaluate(() =>
          [...document.querySelectorAll('#pp .pp-scroll > .pp-ch')]
            .map((element) => (element as HTMLElement).dataset.kind)
            .filter((kind, i, all) => i === 0 || kind !== all[i - 1])
        ),
      {
        message:
          'the stored sections did not render as chapters in stored order',
        timeout: 15_000,
      }
    )
    .toEqual(salesChaptersOf(fixture.sections));
}
