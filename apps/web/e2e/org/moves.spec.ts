/**
 * The move test (Org Home part 10.13, Codex-4mxee.10.13): a move to a
 * local-first place waits on no request.
 *
 * Watch, Listen and Read are drawn from the browser's copy of the org's sets
 * since part 10.9: the frame brings them on arrival, and a move between
 * places asks the server nothing. This presses the moves a person makes
 * (For you, then Browse, Listen, Watch and the back button) and:
 *
 * - BLOCKS when a move onto one of those places makes any data request
 *   (SvelteKit's `__data.json`, a remote function, a worker call): today's
 *   build made 1 or 2. A count never flickers, so it can block
 *   (`move.requests`, `back.requests` in `src/lib/perf/budgets.json`).
 * - REPORTS, never blocks, the time from the click until the new place's
 *   first frame is drawn (`move.drawnMs`, `back.drawnMs`): a timing spreads
 *   on a busy machine.
 *
 * The way of measuring is the performance session's
 * (`perf/measure-browser.mjs`): a probe
 * added before the page's own code records each title change and the frame
 * after it, and the page is asked for uncompressed answers (a preview
 * server's gzip holds a streamed page back). A click is dispatched on the
 * link itself, so no hover preload gives it a head start: the worst case.
 *
 * WHERE IT RUNS. In the E2E Web Tests job, which builds the app (`pnpm
 * build`) and serves that production build through `wrangler dev`
 * (testing.yml, "Start Wrangler dev server"), as one more case: no new job,
 * no shard. Locally it runs against the dev server too; a dev server fetches
 * modules one by one, but modules are scripts, which this never counts.
 *
 * At ONE width, 1440: the moves are the same at every width.
 *
 * And a card opens its piece at the top, at once, with nothing above the
 * fold moving as it fills in (part 10.18 step 6; owner 2026-12-19: "the page
 * does like a scroll up to the top ... we should just start at the top if
 * its a new page", "there should be essentially zero layout shift above the
 * fold"). BLOCKS when the scroll moves anywhere but one jump to the top, or
 * any layout shift after the press has a source above the fold. EVERY shift
 * counts, `hadRecentInput` or not: Chrome flags each one in the 500 ms after
 * an input, and the press is one, so that flag would hide exactly the part of
 * the move this guards.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page, type Request, test } from '@playwright/test';
import { type BudgetsFile, budgetOf } from '../../src/lib/perf/budgets';
import { E2E_BASE_URL, orgUrl } from '../helpers/origin';
import { loginAsSeedViewer } from '../helpers/seed-auth';

const here = dirname(fileURLToPath(import.meta.url));
const BUDGETS = JSON.parse(
  readFileSync(join(here, '../../src/lib/perf/budgets.json'), 'utf8')
) as BudgetsFile;

/** The seed's Of Blood & Bones: viewer@test.com follows it, so is inside. */
const ORG = 'of-blood-and-bones';

const PROBE = `(() => {
  const P = (window.__moves = { titles: [], clicks: [], pops: [] });
  const twoFrames = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));
  let title = null;
  new MutationObserver(() => {
    if (document.title === title) return;
    title = document.title;
    const entry = { t: performance.now(), title, path: location.pathname, painted: null };
    P.titles.push(entry);
    twoFrames(() => { entry.painted = performance.now(); });
  }).observe(document, { subtree: true, childList: true, characterData: true });
  document.addEventListener('click', () => P.clicks.push(performance.now()), true);
  window.addEventListener('popstate', () => P.pops.push(performance.now()), true);
})();`;

/**
 * Every frame's scroll and every layout shift, from the press (`__still`,
 * emptied just before it). A shift is above the fold when a source's box,
 * before or after, starts above the screen's foot. `recent` (Chrome's
 * `hadRecentInput`) is kept to read, never to skip one.
 */
const STILL = `(() => {
  const S = (window.__still = { frames: [], shifts: [] });
  const frame = () => {
    S.frames.push({ t: performance.now(), y: scrollY, path: location.pathname });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      const sources = e.sources ?? [];
      S.shifts.push({
        t: e.startTime,
        value: e.value,
        recent: e.hadRecentInput,
        above: sources.some((s) => Math.min(s.previousRect.top, s.currentRect.top) < innerHeight),
        sources: sources.map((s) => (s.node && s.node.nodeName ? s.node.nodeName + '.' + String(s.node.className || '') : '?')),
      });
    }
  }).observe({ type: 'layout-shift' });
})();`;

interface Still {
  frames: { t: number; y: number; path: string }[];
  shifts: {
    t: number;
    value: number;
    recent: boolean;
    above: boolean;
    sources: string[];
  }[];
}

/** A request a move can wait on: page data, a remote function, a worker call. */
function isDataRequest(req: Request): boolean {
  const url = new URL(req.url());
  return (
    url.pathname.endsWith('/__data.json') ||
    url.pathname.startsWith('/_app/remote/') ||
    req.resourceType() === 'fetch' ||
    req.resourceType() === 'xhr'
  );
}

interface MoveResult {
  move: string;
  landedOn: string;
  requests: string[];
  drawnMs: number | null;
}

/**
 * Press one move and record every data request it makes, from the press
 * until nothing is in flight for a second, and the time to the new place's
 * first frame.
 */
async function press(
  page: Page,
  move: string,
  act: (page: Page) => Promise<void>
): Promise<MoveResult> {
  const before = await page.evaluate(() => {
    const P = (
      window as unknown as {
        __moves: { titles: unknown[]; clicks: unknown[]; pops: unknown[] };
      }
    ).__moves;
    return {
      titles: P.titles.length,
      clicks: P.clicks.length,
      pops: P.pops.length,
      path: location.pathname,
    };
  });
  const seen: string[] = [];
  let inflight = 0;
  let lastChange = Date.now();
  const started = (req: Request) => {
    if (!isDataRequest(req)) return;
    const url = new URL(req.url());
    seen.push(
      `${req.method()} ${url.host === new URL(page.url()).host ? '' : url.origin}${url.pathname}`
    );
    inflight++;
    lastChange = Date.now();
  };
  const ended = (req: Request) => {
    if (!isDataRequest(req)) return;
    inflight--;
    lastChange = Date.now();
  };
  page.on('request', started);
  page.on('requestfinished', ended);
  page.on('requestfailed', ended);
  try {
    await act(page);
    await page.waitForFunction(
      (b) => {
        const P = (
          window as unknown as {
            __moves: { titles: { painted: number | null }[] };
          }
        ).__moves;
        return (
          location.pathname !== b.path &&
          P.titles.length > b.titles &&
          P.titles[b.titles]?.painted != null
        );
      },
      before,
      { polling: 50, timeout: 30_000 }
    );
    // Quiet: nothing in flight for a second (at most ten).
    const end = Date.now() + 10_000;
    while (
      Date.now() < end &&
      (inflight > 0 || Date.now() - lastChange < 1000)
    ) {
      await page.waitForTimeout(100);
    }
  } finally {
    page.off('request', started);
    page.off('requestfinished', ended);
    page.off('requestfailed', ended);
  }
  const timing = await page.evaluate((b) => {
    const P = (
      window as unknown as {
        __moves: {
          titles: { painted: number | null }[];
          clicks: number[];
          pops: number[];
        };
      }
    ).__moves;
    const start = P.clicks[b.clicks] ?? P.pops[b.pops] ?? null;
    const drawn = P.titles[b.titles]?.painted ?? null;
    return { start, drawn, path: location.pathname };
  }, before);
  return {
    move,
    landedOn: timing.path,
    requests: seen,
    drawnMs:
      timing.start == null || timing.drawn == null
        ? null
        : Math.round(timing.drawn - timing.start),
  };
}

/** Click the first visible link to `href`, as the page itself would see a click. */
const clickLink = (href: string) => async (page: Page) => {
  const link = page
    .locator(`a[href="${href}"]`)
    .filter({ visible: true })
    .first();
  await expect(link, `a visible link to ${href}`).toBeVisible();
  await link.evaluate((el: HTMLElement) => el.click());
};

/**
 * The places part 10.10 moves to the browser's copy, one at a time
 * (Codex-4mxee.10.10): a move onto one of them BLOCKS on any data request.
 * For you is pressed too: it keeps its server load (the Front's kept copy
 * needs it; the lead, 2026-12-17, option 1), so its move asks exactly one
 * request, its own data, which reads no worker beyond the org.
 */
const MOVED: ReadonlySet<string> = new Set<string>([
  'portals',
  'you',
  'new',
  'topic',
  'library',
]);

/** The place a path is, as MOVED names it. */
function placeOf(path: string): string {
  if (path === '/') return 'for-you';
  if (path.startsWith('/topics/')) return 'topic';
  return path.slice(1);
}

/**
 * Click the first visible link `selector` finds, as the page itself would see
 * a click. A place with no such link on screen (New since has none when
 * nothing came in) is reached through a link the test adds to the page: the
 * router takes a click on any link, so the move is the same.
 */
const clickFirst =
  (selector: string, fallbackHref?: string) => async (page: Page) => {
    const link = page.locator(selector).filter({ visible: true }).first();
    if ((await link.count()) > 0) {
      await link.evaluate((el: HTMLElement) => el.click());
      return;
    }
    if (!fallbackHref) {
      await expect(link, `a visible link (${selector})`).toBeVisible();
      return;
    }
    await clickHref(fallbackHref)(page);
  };

/** A move to an address through the router, as a click on a link to it would be: a link the test adds. */
const clickHref = (href: string) => async (page: Page) => {
  await page.evaluate((to) => {
    const a = document.createElement('a');
    a.href = to;
    a.textContent = to;
    document.body.append(a);
    a.click();
    a.remove();
  }, href);
};

/**
 * A piece and a portal's sales page (part 10.11, Codex-4mxee.10.11) keep a
 * server load (a visitor's page streams; the piece's buy form and the sales
 * page's redirect for a viewer who owns it are the server's), so a move there
 * asks for its own data. What that answer must not do is re-run the frame:
 * a load that awaits `parent()` makes SvelteKit run every layout above it on
 * the server (2.55 `src/runtime/server/data/index.js`), the org layout's
 * inside check and every part of the org's sets, for an answer the browser
 * throws away. The page's node in its answer says whether its load asked
 * `parent()` (`uses.parent`, which SvelteKit sends for its own re-run rules).
 */
interface OwnData {
  /** Its own data answers, each its path. */
  asked: string[];
  /** The page's node in the first: did its load ask `parent()`? null when it never came. */
  usesParent: boolean | null;
}

/** Watch a move's own data answer (the leaf's `__data.json`), from the press. */
function watchOwnData(page: Page, path: RegExp): () => Promise<OwnData> {
  const asked: string[] = [];
  let address = '';
  let first: Promise<string> | null = null;
  const seen = (res: import('@playwright/test').Response) => {
    const url = new URL(res.url());
    if (!url.pathname.endsWith('/__data.json') || !path.test(url.pathname)) {
      return;
    }
    asked.push(url.pathname);
    address ||= res.url();
    // A body can be gone with the page it was for: then the next is the first.
    first = (first ?? Promise.resolve('')).then(
      (got) => got || res.text().catch(() => '')
    );
  };
  page.on('response', seen);
  return async () => {
    page.off('response', seen);
    if (!first) return { asked, usesParent: null };
    // Chromium can drop a streamed answer's body before it is read: the same
    // address, asked again, says the same of its load.
    const body =
      (await first) || (await (await page.request.get(address)).text());
    const head = JSON.parse(body.split('\n')[0] || '{}') as {
      nodes?: ({ type?: string; uses?: { parent?: unknown } } | null)[];
    };
    const leaf = head.nodes?.at(-1);
    return {
      asked,
      usesParent: leaf?.type === 'data' ? !!leaf.uses?.parent : null,
    };
  };
}

test.describe('Moves between local-first places', () => {
  test.use({
    viewport: { width: 1440, height: 900 },
    extraHTTPHeaders: { 'accept-encoding': 'identity' },
  });

  test('a move to Watch, Listen or Read, or back, waits on no request', async ({
    page,
  }) => {
    const moveRequests = budgetOf(BUDGETS, 'move.requests');
    const backRequests = budgetOf(BUDGETS, 'back.requests');
    const moveDrawn = budgetOf(BUDGETS, 'move.drawnMs');
    const backDrawn = budgetOf(BUDGETS, 'back.drawnMs');
    expect(moveRequests && backRequests && moveDrawn && backDrawn).toBeTruthy();

    await page.addInitScript(PROBE);
    await loginAsSeedViewer(page, { navigateTo: null });
    await page.goto(orgUrl(E2E_BASE_URL, ORG, '/'));
    // Inside, so For you and the places' frame: hydrated once the frame's
    // own link to Browse answers a click.
    await expect(
      page.locator('a[href="/browse"]').filter({ visible: true }).first()
    ).toBeVisible();
    await page.waitForLoadState('networkidle');

    const results: MoveResult[] = [];
    results.push(await press(page, 'For you -> Browse', clickLink('/browse')));
    expect(results[0]?.landedOn).toMatch(/^\/(watch|listen|read)$/);
    // From wherever Browse opened, to Listen then Watch (or the other way).
    const first = results[0]?.landedOn === '/listen' ? '/watch' : '/listen';
    const second = first === '/listen' ? '/watch' : '/listen';
    results.push(await press(page, `-> ${first.slice(1)}`, clickLink(first)));
    results.push(await press(page, `-> ${second.slice(1)}`, clickLink(second)));
    results.push(
      await press(page, 'the back button', (p) =>
        p.goBack({ waitUntil: 'commit' }).then(() => undefined)
      )
    );

    for (const r of results) {
      const isBack = r.move === 'the back button';
      const drawnBudget = isBack ? backDrawn : moveDrawn;
      test.info().annotations.push({
        type: 'move timing (reported, never blocks)',
        description: `${r.move} -> ${r.landedOn}: drawn in ${r.drawnMs ?? '?'} ms (budget ${drawnBudget?.limit} ms), ${r.requests.length} data request(s)`,
      });
      console.log(
        `move ${r.move.padEnd(20)} -> ${r.landedOn.padEnd(8)} drawn ${String(r.drawnMs ?? '?').padStart(5)} ms   requests ${r.requests.length}${r.requests.length ? `: ${r.requests.join(', ')}` : ''}`
      );
    }
    await test.info().attach('moves.json', {
      body: JSON.stringify(results, null, 1),
      contentType: 'application/json',
    });

    // The counts block (budgets.json: counts block, timings report).
    for (const r of results) {
      const limit =
        (r.move === 'the back button' ? backRequests : moveRequests)?.limit ??
        0;
      expect
        .soft(
          r.requests.length,
          `${r.move} -> ${r.landedOn} waited on: ${r.requests.join(', ') || 'nothing'}`
        )
        .toBeLessThanOrEqual(limit);
    }
  });
  test('a move to each of the other places, or back, waits on no request once it is moved', async ({
    page,
  }) => {
    const moveRequests = budgetOf(BUDGETS, 'move.requests');
    const backRequests = budgetOf(BUDGETS, 'back.requests');
    expect(moveRequests && backRequests).toBeTruthy();

    await page.addInitScript(PROBE);
    await loginAsSeedViewer(page, { navigateTo: null });
    await page.goto(orgUrl(E2E_BASE_URL, ORG, '/watch'));
    await expect(
      page.locator('a[href="/"]').filter({ visible: true }).first()
    ).toBeVisible();
    await page.waitForLoadState('networkidle');

    const results: MoveResult[] = [];
    results.push(await press(page, '-> For you', clickFirst('a[href="/"]')));
    results.push(
      await press(page, '-> a topic', clickFirst('a[href^="/topics/"]'))
    );
    // From one topic to another (its Other topics): the copy holds the
    // portals a first page streams (part 10.10), so this asks nothing too.
    results.push(
      await press(page, '-> another topic', async (p) => {
        const here = new URL(p.url()).pathname;
        await clickFirst(`a[href^="/topics/"]:not([href="${here}"])`)(p);
      })
    );
    // A piece of the topic's, pressed last (part 10.11, below): leaving a
    // piece saves where you were, which a move after it would count.
    const pieceHref = await page
      .locator('a[href^="/content/"]')
      .filter({ visible: true })
      .first()
      .getAttribute('href');
    results.push(
      await press(page, '-> New since', clickFirst('a[href="/new"]', '/new'))
    );
    results.push(await press(page, '-> You', clickFirst('a[href="/you"]')));
    results.push(
      await press(page, '-> Your library', clickFirst('a[href="/library"]'))
    );
    results.push(
      await press(page, '-> Portals', clickFirst('a[href="/portals"]'))
    );
    // A portal's sales page, pressed last too (part 10.11, below): one the
    // viewer is not in and that no plan of theirs includes, so its card names
    // a price (a card never prices what is yours), and the page is drawn, not
    // handed on to its inside.
    const priced = page
      .locator('li')
      .filter({ hasText: /£\d/ })
      .locator('a[href^="/journeys/"]:not([href$="/dashboard"])')
      .filter({ visible: true })
      .first();
    await expect(priced, 'a portal to buy, on Portals').toBeVisible();
    const salesHref = await priced.getAttribute('href');
    results.push(
      await press(page, 'the back button', (p) =>
        p.goBack({ waitUntil: 'commit' }).then(() => undefined)
      )
    );
    // A piece and a portal's sales page (part 10.11), last: they keep a server
    // load, so each asks its own data, which must re-run no layout. Reached
    // through the router as a click on their links would be (`clickHref`),
    // from wherever the moves above ended.
    expect(pieceHref, 'a piece, on a topic').toBeTruthy();
    expect(salesHref, 'a portal to buy, on Portals').toBeTruthy();
    const salesData = watchOwnData(page, /^\/journeys\//);
    results.push(
      await press(
        page,
        "-> a portal's sales page",
        clickHref(salesHref ?? '/portals')
      )
    );
    const sales = await salesData();
    const pieceData = watchOwnData(page, /^\/content\//);
    results.push(await press(page, '-> a piece', clickHref(pieceHref ?? '/')));
    const piece = await pieceData();

    for (const r of results) {
      const moved = MOVED.has(placeOf(r.landedOn));
      test.info().annotations.push({
        type: 'move (reported, never blocks)',
        description: `${r.move} -> ${r.landedOn}: drawn in ${r.drawnMs ?? '?'} ms, ${r.requests.length} data request(s)${moved ? '' : ' (keeps its server load)'}`,
      });
      console.log(
        `move ${r.move.padEnd(20)} -> ${r.landedOn.padEnd(16)} drawn ${String(r.drawnMs ?? '?').padStart(5)} ms   requests ${r.requests.length}${r.requests.length ? `: ${r.requests.join(', ')}` : ''}${moved ? '' : '   (keeps its server load)'}`
      );
    }
    await test.info().attach('moves-places.json', {
      body: JSON.stringify(results, null, 1),
      contentType: 'application/json',
    });

    for (const r of results) {
      if (!MOVED.has(placeOf(r.landedOn))) continue;
      const limit =
        (r.move === 'the back button' ? backRequests : moveRequests)?.limit ??
        0;
      expect
        .soft(
          r.requests.length,
          `${r.move} -> ${r.landedOn} waited on: ${r.requests.join(', ') || 'nothing'}`
        )
        .toBeLessThanOrEqual(limit);
    }

    // For you asks its own data and nothing else: no remote read, no second
    // request (budgets.json `move.requests` names why it is out of scope).
    const forYou = results.find((r) => placeOf(r.landedOn) === 'for-you');
    expect
      .soft(forYou?.requests, 'the move to For you asks only its own data')
      .toEqual(['GET /__data.json']);

    // A piece and a sales page ask for their own data once, and that answer
    // re-runs no layout: their loads read the org without `parent()`.
    for (const [name, own] of [
      ['a piece', piece],
      ["a portal's sales page", sales],
    ] as const) {
      console.log(
        `own data ${name.padEnd(22)} asked ${own.asked.length}: ${own.asked.join(', ') || 'nothing'}   its load asked parent(): ${own.usesParent ?? '?'}`
      );
      expect
        .soft(own.asked, `the move to ${name} asks its own data once`)
        .toHaveLength(1);
      expect
        .soft(
          own.usesParent,
          `the move to ${name} re-runs no layout (its load asks no parent())`
        )
        .toBe(false);
    }
  });

  test('a card opens its piece at the top, at once, with nothing above the fold moving', async ({
    page,
  }) => {
    await page.addInitScript(STILL);
    await loginAsSeedViewer(page, { navigateTo: null });
    await page.goto(orgUrl(E2E_BASE_URL, ORG, '/watch'));
    const pieces = page
      .locator('main a[href*="/content/"]')
      .filter({ visible: true });
    await expect(pieces.first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    // The held page, and a piece's, are read after the place (step 7): a
    // press is held once both are in.
    await page
      .waitForFunction(
        () =>
          [/HeldPage/, /PieceHeld/].every((read) =>
            performance
              .getEntriesByType('resource')
              .some((e) => read.test(e.name))
          ),
        null,
        { timeout: 15_000 }
      )
      .catch(() => undefined);

    // Scrolled down, as a person browsing is, with a card in view.
    const total = await page.evaluate(
      () => document.documentElement.scrollHeight - innerHeight
    );
    await page.evaluate(
      (y) => window.scrollTo({ top: y, behavior: 'instant' }),
      Math.min(1200, total)
    );
    const from = await page.evaluate(() => scrollY);
    expect(
      from,
      'Watch scrolls, so the move has a scroll to lose'
    ).toBeGreaterThan(0);
    let card = pieces.first();
    for (let i = 0, n = await pieces.count(); i < n; i++) {
      const box = await pieces.nth(i).boundingBox();
      if (box && box.y > 80 && box.y + box.height < 860) {
        card = pieces.nth(i);
        break;
      }
    }
    // Cold: pressed at once, so no hover reads the piece ahead.
    await page.evaluate(() => {
      const s = (window as unknown as { __still: Still }).__still;
      s.frames.length = 0;
      s.shifts.length = 0;
    });
    await card.click();
    await page.waitForURL(/\/content\//);
    await expect(page.locator('.content-detail h1').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    // What streams in (the shelf, the buy box) lands and arrives.
    await page.waitForTimeout(2_000);

    const still = await page.evaluate(
      () => (window as unknown as { __still: Still }).__still
    );
    await test.info().attach('still.json', {
      body: JSON.stringify(still, null, 1),
      contentType: 'application/json',
    });
    // The scroll on each frame, where it changed: where it was, then the top.
    const ys = still.frames
      .map((f) => f.y)
      .filter((y, i, all) => i === 0 || y !== all[i - 1]);
    console.log(
      `card -> piece: scroll ${ys.join(' -> ')}, ${still.shifts.length} shift(s) (${still.shifts.filter((s) => s.recent).length} flagged as recent input)`
    );
    expect(
      ys,
      'the scroll from the press: one jump to the top, never a glide or a stop on the way'
    ).toEqual([from, 0]);
    const above = still.shifts.filter((s) => s.above);
    expect(
      above.reduce((sum, s) => sum + s.value, 0),
      `layout shift above the fold: ${JSON.stringify(above)}`
    ).toBe(0);
  });
});
