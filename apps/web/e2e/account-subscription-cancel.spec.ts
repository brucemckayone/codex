import { expect, test } from '@playwright/test';
import { loginAsSeedViewer } from './helpers/seed-auth';
import { workerUrl } from './helpers/workers';

/**
 * Account Subscription Cancel Flow E2E Tests
 *
 * Covers the cancel paths in docs/payments/subscriptions.md and docs/payments/access.md:
 *
 *   1. Cancel button → optimistic CANCELLING flip (no hard refresh)
 *   2. currentPeriodEnd remains visible (revocation at period end)
 *   3. Refresh persists CANCELLING (server-reconciled, not just optimistic)
 *   4. Taken up again, it is ACTIVE, and still so after a refresh
 *   5. Network error during cancel rolls back to ACTIVE
 *
 * Fixture strategy — seed-based:
 *   The monorepo seed (`packages/database/scripts/seed/commerce.ts`) creates an
 *   ACTIVE subscription for `viewer@test.com` on `studio-alpha` (tier "Standard").
 *   We log in as the seeded viewer because the seed guarantees this state on every
 *   `pnpm db:seed` run — no ad-hoc subscription fixture needed.
 *
 *   The task description referenced `creator@test.com`, but creators own orgs —
 *   they don't subscribe to them, so the seed keeps the subscription on the viewer.
 *   The SEED_PASSWORD (`Test1234!`) matches the memory `reference_test_credentials`.
 *
 * Idempotency:
 *   After each test we call `reactivateSubscription` via the UI so successive runs
 *   find an ACTIVE subscription again. If that fails the next run's first test will
 *   still pass because it only asserts "at least one subscription is cancellable" —
 *   a CANCELLING sub that was left behind simply won't match the active-row selector.
 *
 * Prereqs:
 *   - `pnpm db:seed` has populated the DB
 *   - auth worker, ecom-api worker, sveltekit dev server running (playwright.config.ts
 *     auto-starts these when PLAYWRIGHT_BASE_URL is not set)
 */

const SEEDED_ORG_NAME = 'Studio Alpha';

/**
 * Locate the subscription card for the seeded org by matching the org name.
 * Returns the Card root so tests can scope further locators to that card.
 */
function subscriptionCard(
  page: import('@playwright/test').Page,
  orgName = SEEDED_ORG_NAME
) {
  // `.subscription-card` is the outer flex container inside Card.Content.
  return page.locator('.subscription-card').filter({ hasText: orgName });
}

/**
 * If any subscription is CANCELLING at the end of a test, reactivate it so
 * the next run starts from a clean ACTIVE state.
 */
async function reactivateIfCancelling(page: import('@playwright/test').Page) {
  const card = subscriptionCard(page);
  if ((await card.count()) === 0) return;
  const reactivateBtn = card.getByTestId('subscription-reactivate-button');
  if ((await reactivateBtn.count()) === 0) return;
  if (!(await reactivateBtn.first().isVisible())) return;

  await reactivateBtn.first().click();
  // Wait for the card to flip back to Active (best-effort — don't fail teardown;
  // that taking it up again WORKS has a case of its own below)
  await expect(card.locator('text=/^Active$/i'))
    .toBeVisible({
      timeout: 5000,
    })
    .catch(() => {});
}

/**
 * Press `control` and wait for the server's answer to it. The badge changes at
 * the press, before there is one, so a page loaded again right after would only
 * end the request. A refusal is answered too: what it did is read after.
 */
async function pressAndBeAnswered(
  page: import('@playwright/test').Page,
  control: import('@playwright/test').Locator
) {
  const answered = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.url().includes('/_app/remote/')
  );
  await control.click();
  await answered;
}

test.describe
  .serial('Account — Cancel Subscription Flow', () => {
    test.beforeAll(async ({ request }) => {
      // Skip the suite cleanly if the auth worker isn't up — matches auth-flow.spec.ts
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

    test.afterEach(async ({ page }) => {
      // Best-effort teardown — idempotency per task constraint.
      await page.goto('/account/subscriptions').catch(() => {});
      await reactivateIfCancelling(page);
    });

    test('cancel flips to CANCELLING without hard refresh and keeps currentPeriodEnd visible', async ({
      page,
    }) => {
      await loginAsSeedViewer(page);
      await page.goto('/account/subscriptions');

      // Page title present → server load returned. Matches messages/en.json subscription_manage.
      await expect(page.locator('h1.page-title')).toBeVisible({
        timeout: 10_000,
      });
      // Wait for hydration — Melt UI dialog requires client JS to have mounted
      // before the Cancel button will open the controlled dialog.
      await page.waitForLoadState('networkidle', { timeout: 10_000 });

      // Track whether a full navigation happens — if the page reloads between
      // the click and the CANCELLING assertion, this test's purpose is defeated.
      let navigationCount = 0;
      const onFrameNav = () => {
        navigationCount++;
      };
      page.on('framenavigated', onFrameNav);

      const card = subscriptionCard(page);
      await expect(card).toHaveCount(1, { timeout: 5000 });

      // Sanity: card starts ACTIVE and has a "Cancel" button.
      const statusBadge = card.locator('.badge, [class*="badge"]').first();
      await expect(statusBadge).toHaveText(/Active/i, { timeout: 5000 });

      // Period-end text is visible BEFORE cancel (baseline for step 6).
      // Matches either the active-state label ("Current period ends …") or the
      // cancelling-state label ("This subscription will end on …").
      // Post-cancel renders BOTH "This subscription will end on …" banner
      // AND the static "Current period ends …" line in the meta block; use
      // .first() to pick whichever appears (either signals success).
      const periodEndLocator = card
        .locator('text=/Current period ends|will end on/i')
        .first();
      await expect(periodEndLocator).toBeVisible({ timeout: 5000 });

      const cancelBtn = card.getByTestId('subscription-cancel-button');
      await cancelBtn.click();

      // Confirmation dialog opens — confirm submission.
      // Melt UI dialog portals to <body>; the confirm button is the
      // destructive "Cancel at end of period" CTA.
      const confirmBtn = page.getByTestId('cancel-dialog-confirm-button');
      await expect(confirmBtn).toBeVisible({ timeout: 3000 });
      await confirmBtn.click();

      // ASSERT (critical): badge flips to CANCELLING with NO full page reload.
      // The pre-existing navigation (from `page.goto('/account/subscriptions')`)
      // counts once; any additional nav would indicate a reload.
      //
      // Timing: the optimistic mutation is synchronous but the re-render requires
      // a microtask tick. Once the remote cancelSubscription resolves (network
      // round-trip to ecom-api), an `invalidate('account:subscriptions')` re-runs
      // the server load and replaces data.subscriptions. We assert on the final
      // visible state — "Cancelling" — which covers both the optimistic window
      // and the server-reconciled window.
      //
      // 10s budget matches subscription-cross-device.spec.ts:162 — under
      // Playwright workers=2 the cancel pipeline (Stripe API + DB update +
      // KV invalidate + SvelteKit re-render) can take >5s when another
      // spec is concurrently hitting ecom-api/auth-worker.
      const navBaseline = navigationCount;

      await expect(statusBadge).toHaveText(/Cancelling/i, { timeout: 10_000 });

      // No extra navigation fired — the update happened in place.
      // (invalidate() re-runs the server load in-place, not via a navigation.)
      expect(navigationCount).toBe(navBaseline);

      // ASSERT: currentPeriodEnd still visible (revocation is at period end).
      await expect(
        card.locator('text=/Current period ends|will end on/i').first()
      ).toBeVisible();

      page.off('framenavigated', onFrameNav);
    });

    test('reload after cancel persists CANCELLING (server-reconciled, not optimistic)', async ({
      page,
    }) => {
      await loginAsSeedViewer(page);
      await page.goto('/account/subscriptions');
      await page.waitForLoadState('networkidle', { timeout: 10_000 });

      const card = subscriptionCard(page);
      await expect(card).toHaveCount(1, { timeout: 5000 });

      const statusBadge = card.locator('.badge, [class*="badge"]').first();
      // Previous test may have left ACTIVE (afterEach reactivated it) — cancel again.
      if (!(await statusBadge.textContent())?.match(/Cancelling/i)) {
        const cancelBtn = card.getByTestId('subscription-cancel-button');
        await cancelBtn.click();
        const confirmBtn = page.getByTestId('cancel-dialog-confirm-button');
        await expect(confirmBtn).toBeVisible({ timeout: 3000 });
        await confirmBtn.click();
        await expect(statusBadge).toHaveText(/Cancelling/i, { timeout: 5000 });
      }

      // Explicit reload — this is the ONE allowed reload in this spec, used to
      // prove the CANCELLING state was persisted on the server (not just optimistic).
      await page.reload();

      const cardAfter = subscriptionCard(page);
      await expect(cardAfter).toHaveCount(1, { timeout: 10_000 });
      const badgeAfter = cardAfter.locator('.badge, [class*="badge"]').first();
      await expect(badgeAfter).toHaveText(/Cancelling/i, { timeout: 5000 });
    });

    test('taken up again, it is Active, and still so after a reload', async ({
      page,
    }) => {
      await loginAsSeedViewer(page);
      await page.goto('/account/subscriptions');
      await page.waitForLoadState('networkidle', { timeout: 10_000 });

      const card = subscriptionCard(page);
      await expect(card).toHaveCount(1);
      const statusBadge = card.locator('.badge, [class*="badge"]').first();
      // Active, unless the tidying after the case before could not mend it.
      if (!(await statusBadge.textContent())?.match(/Cancelling/i)) {
        await card.getByTestId('subscription-cancel-button').click();
        await pressAndBeAnswered(
          page,
          page.getByTestId('cancel-dialog-confirm-button')
        );
      }
      await expect(statusBadge).toHaveText(/Cancelling/i, { timeout: 10_000 });

      const takeUpAgain = card.getByTestId('subscription-reactivate-button');
      await pressAndBeAnswered(page, takeUpAgain);
      await expect(statusBadge).toHaveText(/^\s*Active\s*$/i);

      // Only a page loaded again says what the server kept.
      await page.reload();
      await expect(statusBadge).toHaveText(/^\s*Active\s*$/i, {
        timeout: 10_000,
      });
      await expect(card.getByText(/will end on/i)).toHaveCount(0);
      await expect(
        card.getByTestId('subscription-cancel-button')
      ).toBeVisible();
      await expect(takeUpAgain).toHaveCount(0);
    });

    test('network failure mid-cancel rolls back optimistic state to ACTIVE', async ({
      page,
    }) => {
      await loginAsSeedViewer(page);
      await page.goto('/account/subscriptions');
      await page.waitForLoadState('networkidle', { timeout: 10_000 });

      const card = subscriptionCard(page);
      await expect(card).toHaveCount(1, { timeout: 5000 });

      const statusBadge = card.locator('.badge, [class*="badge"]').first();

      // The subscription might still be CANCELLING from prior test if afterEach
      // couldn't reactivate (e.g. test failure). If so, reactivate first via UI.
      if ((await statusBadge.textContent())?.match(/Cancelling/i)) {
        const reactivateBtn = card.getByTestId(
          'subscription-reactivate-button'
        );
        await reactivateBtn.click();
        await expect(statusBadge).toHaveText(/Active/i, { timeout: 5000 });
      }

      // Install route interceptor AFTER the page is hydrated and the initial
      // subscription state is loaded, so we don't break the initial render.
      // SvelteKit remote functions POST to `/_app/remote/{id}` — intercept ALL
      // such POSTs with a 500 so `cancelSubscription` fails.
      await page.route('**/_app/remote/**', async (route) => {
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({
              type: 'error',
              error: { message: 'Simulated network failure for E2E' },
            }),
          });
          return;
        }
        await route.continue();
      });

      const cancelBtn = card.getByTestId('subscription-cancel-button');
      await cancelBtn.click();
      const confirmBtn = page.getByTestId('cancel-dialog-confirm-button');
      await expect(confirmBtn).toBeVisible({ timeout: 3000 });
      await confirmBtn.click();

      // The optimistic flip may flash CANCELLING briefly, but the rollback MUST
      // restore ACTIVE once the 500 comes back. Assert on the final state.
      // 5s is generous — the remote function error path is synchronous once
      // the POST resolves.
      await expect(statusBadge).toHaveText(/Active/i, { timeout: 5000 });

      // Sanity: an error alert is surfaced to the user (the dialog stays open
      // on error so users can retry).
      await expect(page.locator('[role="alert"], .alert').first()).toBeVisible({
        timeout: 3000,
      });

      // Clean up the route so afterEach can hit the real endpoint.
      await page.unroute('**/_app/remote/**');
    });
  });
