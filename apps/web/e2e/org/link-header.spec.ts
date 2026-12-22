/**
 * The header cap (Org Home part 10.19, Codex-4mxee.10.19): a page's response
 * header stays small, because its script list is in its head.
 *
 * WHY. SvelteKit 2 sent every page's JS modulepreloads in a `Link` header:
 * 18–20 kB, ~14 kB after HTTP/2 header compression, on every full load. That
 * is about what a new connection may send before it waits for the client, so
 * on a fresh connection the first byte waited a round trip.
 * `$lib/server/head-preloads` now refuses every `preload` and writes the
 * scripts and fonts into the head.
 *
 * WHAT IT CHECKS, per place, signed out and as the seed's member:
 * - the response header, as the browser received it, is at most HEADER_CAP;
 * - no `Link` entry is a modulepreload;
 * - the page's head has its scripts (`<link rel="modulepreload">`), before
 *   its first script;
 * - every font preload in the head carries `crossorigin`.
 * The page is loaded by the browser: Node's HTTP client refuses a header
 * over 16 kB outright, which would fail this for the wrong reason.
 *
 * WHERE IT RUNS. As moves.spec: a case in the E2E Web Tests job, which builds
 * the app and serves that production build (`preload` is never called in
 * dev, so only a build shows it).
 */
import { expect, type Page, test } from '@playwright/test';
import { E2E_BASE_URL, orgUrl } from '../helpers/origin';
import { loginAsSeedViewer } from '../helpers/seed-auth';

/** The seed's Of Blood & Bones: viewer@test.com follows it, so is inside. */
const ORG = 'of-blood-and-bones';

/**
 * Bytes. Measured on a preview build (2026-12-22), every place signed in and
 * out: 17.1-21.2 kB while the list rode the `Link` header, 1,738 B once it
 * moved to the head, of which the CSP is 1,214 B. 2 kB leaves about 300 B for
 * a new security header; a script list creeping back in fails at once.
 */
const HEADER_CAP = 2048;

async function readPlace(page: Page, path: string) {
  const sent = await page.goto(orgUrl(E2E_BASE_URL, ORG, path));
  expect(sent, path).not.toBeNull();
  if (!sent) throw new Error(`${path}: no response`);
  expect(sent.status(), path).toBe(200);
  const { responseHeadersSize } = await sent.request().sizes();
  const link = sent.headers().link ?? '';
  const html = await sent.text();
  const head = html.slice(0, html.indexOf('</head>'));
  const preloads = [
    ...head.matchAll(/<link href="[^"]+" rel="modulepreload">/g),
  ].map((m) => m.index ?? 0);
  return {
    headerBytes: responseHeadersSize,
    linkModulepreloads: link
      .split(',')
      .filter((e) => /rel="?modulepreload/.test(e)).length,
    headPreloads: preloads.length,
    beforeFirstScript: preloads.every((at) => at < head.indexOf('<script')),
    // A font is fetched in CORS mode: a preload without `crossorigin` is not
    // the request the stylesheet makes, so the font is fetched twice.
    fontsWithoutCors: [...head.matchAll(/<link [^>]*as="font"[^>]*>/g)].filter(
      (m) => !/\scrossorigin\b/.test(m[0])
    ).length,
  };
}

function expectSmall(path: string, r: Awaited<ReturnType<typeof readPlace>>) {
  expect(r.headerBytes, `${path}: response header bytes`).toBeLessThanOrEqual(
    HEADER_CAP
  );
  expect(
    r.linkModulepreloads,
    `${path}: modulepreloads in the Link header`
  ).toBe(0);
  expect(r.headPreloads, `${path}: modulepreloads in the head`).toBeGreaterThan(
    0
  );
  expect(
    r.beforeFirstScript,
    `${path}: the head's preloads come before its first script`
  ).toBe(true);
  expect(r.fontsWithoutCors, `${path}: font preloads without crossorigin`).toBe(
    0
  );
}

test.describe("A page's response header", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  // Locally Playwright's webServer is `pnpm dev`, where Kit never calls
  // `preload`: the head has no list, and every case would fail for the wrong
  // reason. A dev server's head imports Kit's client from its source; a build
  // imports `_app/immutable/entry/start.*.js`. (Vite's `/@vite/client` is not
  // in the HTML: the entry imports it.) Skip only on that positive mark, and
  // never in CI: CI serves the build, so a dev page there is a broken setup
  // and fails here, or a misfiring skip would turn the guard off unseen.
  test.beforeEach(async ({ page }) => {
    const sent = await page.goto(orgUrl(E2E_BASE_URL, ORG, '/'));
    const html = (await sent?.text()) ?? '';
    const servedByDev = html.includes(
      '@sveltejs/kit/src/runtime/client/entry.js'
    );
    expect(
      servedByDev && Boolean(process.env.CI),
      'CI served this page from a dev server: the header guard needs the build (preload is a build-time option)'
    ).toBe(false);
    test.skip(
      servedByDev,
      'preload is a build-time option: this runs on the build CI serves'
    );
  });

  test('stays under the cap, its scripts in the head: signed out', async ({
    page,
  }) => {
    for (const path of [
      '/',
      '/content/morning-somatic-flow',
      '/journeys/bone-deep',
    ])
      expectSmall(path, await readPlace(page, path));
  });

  test('stays under the cap, its scripts in the head: the member', async ({
    page,
  }) => {
    await loginAsSeedViewer(page, { navigateTo: null });
    for (const path of [
      '/',
      '/watch',
      '/topics/healing',
      '/content/morning-somatic-flow',
      '/portals',
    ])
      expectSmall(path, await readPlace(page, path));
  });
});
