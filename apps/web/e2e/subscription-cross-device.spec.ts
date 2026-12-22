import { expect, test } from '@playwright/test';
import { loginAsSeedViewer, SEED_VIEWER_2 } from './helpers/seed-auth';
import { workerUrl } from './helpers/workers';

/**
 * Cross-Device Subscription Visibility-Change E2E Tests
 *
 * Covers the cross-device rule in docs/payments/access.md ("Keeping caches in step"):
 *   "cancel A, state visible on B after visibility change"
 *
 * Flow:
 *   Tab A: log in as viewer@test.com, go to /account/subscriptions, cancel the
 *          seeded Studio Alpha subscription.
 *   Tab B: log in as the same user in a second browser context (simulating a
 *          second device / second tab that doesn't share the first context's
 *          in-memory state), navigate to the Studio Alpha /pricing page where
 *          the effective subscription status is rendered on the user's current
 *          tier card.
 *   Tab B: dispatch a `visibilitychange` event. The org layout listens for this
 *          and triggers `invalidate('cache:org-versions')`, which re-runs the
 *          server load and re-fetches subscription context. The user's tier
 *          card should flip from "Current plan" (active) to the "Cancelling" /
 *          "Reactivate plan" affordance.
 *
 * Fixture strategy:
 *   Use the seeded viewer2@test.com user, who starts each `pnpm db:seed` run
 *   with an ACTIVE subscription to studio-alpha. viewer@test.com is owned by
 *   account-subscription-cancel.spec.ts — routing this spec to viewer2 keeps
 *   the two cancel-flow specs on independent DB rows so Playwright workers=2
 *   doesn't race them on the same seeded subscription.
 *
 * Idempotency: afterEach reactivates if CANCELLING so the next run starts clean.
 *
 * Prereqs (matches playwright.config.ts webServer list):
 *   - auth, ecom-api, organization-api and content-api (ports: SERVICE_PORTS)
 *   - SvelteKit dev server on lvh.me, the default port (wildcard DNS → 127.0.0.1)
 */

const SEEDED_ORG_SLUG = 'studio-alpha';
const SEEDED_ORG_NAME = 'Studio Alpha';

function subscriptionCard(
  page: import('@playwright/test').Page,
  orgName = SEEDED_ORG_NAME
) {
  return page.locator('.subscription-card').filter({ hasText: orgName });
}

test.describe('Cross-device subscription sync via visibilitychange', () => {
  test.beforeAll(async ({ request }) => {
    try {
      const res = await request.get(`${workerUrl('AUTH')}/health`);
      if (!res.ok())
        test.skip(true, `Auth worker not running at ${workerUrl('AUTH')}`);
    } catch {
      test.skip(true, `Auth worker not running at ${workerUrl('AUTH')}`);
    }
    try {
      const res = await request.get(`${workerUrl('ECOMMERCE')}/health`);
      if (!res.ok())
        test.skip(
          true,
          `Ecom-api worker not running at ${workerUrl('ECOMMERCE')}`
        );
    } catch {
      test.skip(
        true,
        `Ecom-api worker not running at ${workerUrl('ECOMMERCE')}`
      );
    }
  });

  test.afterEach(async ({ browser }) => {
    // Best-effort teardown in a fresh context — the test's own contexts are
    // closed automatically by Playwright at test end. We open a short-lived
    // context to put the subscription back to ACTIVE if it was left CANCELLING.
    const cleanupCtx = await browser.newContext();
    const cleanupPage = await cleanupCtx.newPage();
    try {
      await loginAsSeedViewer(cleanupPage, { user: SEED_VIEWER_2 });
      await cleanupPage.goto('/account/subscriptions');
      const card = subscriptionCard(cleanupPage);
      if ((await card.count()) > 0) {
        const reactivateBtn = card.getByTestId(
          'subscription-reactivate-button'
        );
        if (
          (await reactivateBtn.count()) > 0 &&
          (await reactivateBtn.first().isVisible())
        ) {
          await reactivateBtn.first().click();
          await expect(card.locator('text=/^Active$/i'))
            .toBeVisible({
              timeout: 5000,
            })
            .catch(() => {});
        }
      }
    } catch {
      // Never fail the test in teardown.
    } finally {
      await cleanupCtx.close();
    }
  });

  test('Tab B reflects CANCELLING after visibilitychange following Tab A cancel', async ({
    browser,
  }) => {
    // ── Tab A: log in and cancel ───────────────────────────────────────────
    const ctxA = await browser.newContext();
    const pageA = await ctxA.newPage();
    await loginAsSeedViewer(pageA, { user: SEED_VIEWER_2 });
    await pageA.goto('/account/subscriptions');
    await pageA.waitForLoadState('networkidle', { timeout: 10_000 });

    const cardA = subscriptionCard(pageA);
    await expect(cardA).toHaveCount(1, { timeout: 10_000 });
    const badgeA = cardA.locator('.badge, [class*="badge"]').first();
    // If it's not active (e.g. the previous run left it cancelling and teardown
    // failed), reactivate first so the test starts from a known state.
    if (!(await badgeA.textContent())?.match(/Active/i)) {
      const reactivateBtn = cardA.getByTestId('subscription-reactivate-button');
      await reactivateBtn.click();
      await expect(badgeA).toHaveText(/Active/i, { timeout: 5000 });
    }

    // ── Tab B: open BEFORE the cancel so it captures the initial ACTIVE state
    //
    // Copy auth cookies from Tab A's context instead of re-logging-in via the
    // form. Two consecutive form-submit logins from the same source IP can
    // hit the auth worker's 5/15min rate-limit (auth-rate-limiter middleware)
    // when the suite is run in a tight loop. Cookie-copy is the equivalent
    // user state — a second tab opened by the same user — and stays under
    // the rate-limit ceiling. Both contexts share `.lvh.me` so the cookies
    // propagate to subdomain navigations (per the cookie-domain fix in
    // PR #261 commit 95a2194a).
    const ctxB = await browser.newContext();
    const pageB = await ctxB.newPage();
    const aCookies = await ctxA.cookies();
    await ctxB.addCookies(aCookies);

    // Pricing page on the org subdomain — renders the user's effective tier
    // status via the layout's streamed subscriptionContext. Root-relative
    // path per CLAUDE.md rule (slug is in hostname, not path).
    //
    // Derive orgBase from Tab A's URL (it's already navigated past
    // /account/subscriptions). `pageB.url()` is `about:blank` until first
    // goto — using that as a `new URL` source yields `about://...` and the
    // subsequent goto silently lands on the wrong host (or about:blank).
    const baseURL = new URL(pageA.url());
    const orgBase = `${baseURL.protocol}//${SEEDED_ORG_SLUG}.${baseURL.host}`;
    await pageB.goto(`${orgBase}/pricing`);
    await pageB.waitForLoadState('networkidle', { timeout: 15_000 });

    // Wait for the user's current-plan CTA to render on the org pricing
    // page (the disabled "Current Plan" button on the matched tier card).
    await expect(pageB.getByTestId('tier-cta-current').first()).toBeVisible({
      timeout: 15_000,
    });
    // "Reactivate" must NOT be present yet — that CTA only shows once the
    // subscription is in the cancelling state.
    await expect(pageB.getByTestId('tier-cta-reactivate')).toHaveCount(0);

    // ── Tab A: perform the cancel ──────────────────────────────────────────
    const cancelBtn = cardA.getByTestId('subscription-cancel-button');
    await cancelBtn.click();
    const confirmBtnA = pageA.getByTestId('cancel-dialog-confirm-button');
    await expect(confirmBtnA).toBeVisible({ timeout: 3000 });
    await confirmBtnA.click();
    await expect(badgeA).toHaveText(/Cancelling/i, { timeout: 10_000 });

    // ── Tab B: simulate tab return via visibilitychange ────────────────────
    // The org layout checks its versions on a return to the tab, at most once
    // a minute, and the page's own load counts as the first check
    // (Codex-4mxee.10.9). So this return comes a minute after it: the page's
    // clock is moved on, then the event is dispatched on `document` (per the
    // layout's listener), after the cancel is committed on the server.
    // Playwright's page does NOT change visibility on its own.
    //
    // The version itself is supplied here. A deployed app's workers share one
    // KV, where the cancel bumps it; this suite's workers each keep their own,
    // so the web app's never moves. Everything after the answer is the app's.
    await pageB.route(
      /\/_app\/remote\/[^/]+\/readOrgVersionsNow/,
      async (route) => {
        const response = await route.fetch();
        const answer = (await response.json()) as { result: string };
        // The remote wire format (devalue): the values, then the map's indexes
        // into them at the front.
        const wire = JSON.parse(answer.result) as [
          Record<string, number>,
          ...unknown[],
        ];
        const key = Object.keys(wire[0]).find((k) =>
          k.includes(':subscription:')
        );
        if (!key) throw new Error('the check reads no subscription version');
        await pageB.evaluate((k) => {
          const seen = JSON.parse(
            localStorage.getItem('codex-versions') ?? '{}'
          );
          localStorage.setItem(
            'codex-versions',
            JSON.stringify({ ...seen, [k]: 'before the cancel' })
          );
        }, key);
        wire[0][key] = wire.push('after the cancel') - 1;
        await route.fulfill({
          response,
          json: { ...answer, result: JSON.stringify(wire) },
        });
      }
    );
    await pageB.evaluate(() => {
      const now = Date.now.bind(Date);
      Date.now = () => now() + 61_000;
      document.dispatchEvent(new Event('visibilitychange'));
    });

    // Assert: the Reactivate button appears (Tab B has caught up): the check
    // finds the subscription's version moved, and the plan is read again.
    await expect(pageB.getByTestId('tier-cta-reactivate').first()).toBeVisible({
      timeout: 15_000,
    });

    await ctxA.close();
    await ctxB.close();
  });
});
