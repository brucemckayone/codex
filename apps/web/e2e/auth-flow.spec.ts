import { expect } from '@playwright/test';
import { test } from './fixtures/auth';
import { E2E_BASE_URL, orgUrl } from './helpers/origin';
import { workerUrl } from './helpers/workers';

/**
 * Auth Flow E2E Tests
 *
 * Tests the full authentication lifecycle through the browser:
 * register → the emailed link → login → session persistence → error cases.
 *
 * Joining starts on a space, on a page only its members see, because that is
 * the longest way: the page they were going to travels through signing in,
 * signing up, and the link in the email.
 *
 * Prerequisites:
 * - SvelteKit dev server running (auto-started by Playwright config)
 * - Auth worker running on its SERVICE_PORTS.AUTH port (`cd workers/auth && pnpm dev`)
 */

const AUTH_WORKER_URL = workerUrl('AUTH');

const TEST_USER = {
  name: 'E2E Test User',
  email: `e2e-${Date.now()}@test.com`,
  password: 'SecurePass123!@#',
};

/** A seeded space, and its page that asks for a sign-in first. */
const SPACE = 'studio-alpha';
const GOING_TO = '/library';
/** The page they were going to, on that space, and nowhere else. */
const ARRIVED = new RegExp(`^http://${SPACE}\\.[^/]+${GOING_TO}(\\?|$)`);

/**
 * The link in "confirm your email", as the email holds it: the page of the
 * space they joined from, with the token and where they were going. The email
 * itself is not read here. That it holds exactly this is proved in
 * `workers/auth/src/__test__/emailed-links.test.ts` (`confirmationLink`).
 */
async function emailedLink(
  request: import('@playwright/test').APIRequestContext,
  email: string
): Promise<string> {
  const tokenRes = await request.get(
    `${AUTH_WORKER_URL}/api/test/verification-token/${encodeURIComponent(email)}`
  );
  if (!tokenRes.ok()) {
    throw new Error(
      `Failed to get verification token for ${email}: ${tokenRes.status()} ${await tokenRes.text()}`
    );
  }
  const { token } = (await tokenRes.json()) as { token: string };
  const link = new URL(orgUrl(E2E_BASE_URL, SPACE, '/verify-email'));
  link.searchParams.set('token', token);
  link.searchParams.set('redirect', GOING_TO);
  return link.href;
}

test.describe
  .serial('Auth Flow E2E', () => {
    test.beforeAll(async ({ request }) => {
      try {
        const res = await request.get(`${workerUrl('AUTH')}/health`);
        if (!res.ok())
          test.skip(true, `Auth worker not running at ${workerUrl('AUTH')}`);
      } catch {
        test.skip(true, `Auth worker not running at ${workerUrl('AUTH')}`);
      }
    });

    test('registers a new user and redirects to /verify-email', async ({
      page,
    }) => {
      // Signed out, on the way to a page that asks for a sign-in.
      await page.goto(orgUrl(E2E_BASE_URL, SPACE, GOING_TO));
      await expect(page).toHaveURL(/\/login\?redirect=%2Flibrary$/);
      await page.locator('.auth-footer a', { hasText: 'Sign up' }).click();
      await expect(page).toHaveURL(/\/register\?redirect=%2Flibrary$/);

      await page.fill('input[name="name"]', TEST_USER.name);
      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      await page.fill('input[name="confirmPassword"]', TEST_USER.password);
      await page.click('button[type="submit"]');

      await expect(page).toHaveURL(/\/verify-email\?redirect=%2Flibrary$/, {
        timeout: 10_000,
      });
    });

    test('rejects login before email verification', async ({ page }) => {
      await page.goto('/login');

      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      await page.click('button[type="submit"]');

      // Should show error and stay on /login
      await expect(page.locator('[role="alert"]')).toBeVisible({
        timeout: 10_000,
      });
      await expect(page).toHaveURL(/\/login/);
    });

    test('the emailed link lets them in, on the page they were going to', async ({
      page,
      request,
    }) => {
      // Asked for here and not sooner: the refused sign-in above sent another.
      const link = await emailedLink(request, TEST_USER.email);
      await page.goto(link);
      await expect(page.getByText('Your email is confirmed.')).toBeVisible();
      // It goes on by itself, and nobody types a password. Had the page been
      // lost on the way it would be `/`, a space's own first page.
      await expect(page).toHaveURL(ARRIVED, { timeout: 30_000 });

      // A mail scanner is often the first to open it. Opened again, signed
      // out, it is no error: they sign in, and still get to that page.
      await page.context().clearCookies();
      await page.goto(link);
      await expect(page.getByText('Your email is confirmed.')).toBeVisible();
      await expect(
        page.locator('.auth-footer a', { hasText: 'Sign in' })
      ).toHaveAttribute('href', '/login?redirect=%2Flibrary');
    });

    test('logs in after email verification and redirects to /library', async ({
      page,
    }) => {
      await page.goto('/login');

      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      // noWaitAfter: login triggers navigation; let the URL assertion handle the wait
      await page.click('button[type="submit"]', { noWaitAfter: true });

      await expect(page).toHaveURL(/\/library/, { timeout: 30_000 });
    });

    test('session persists across navigation', async ({ page }) => {
      // Use the TEST_USER from tests 1-3 (already registered and verified)
      await page.goto('/login');

      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      await page.click('button[type="submit"]', { noWaitAfter: true });

      await expect(page).toHaveURL(/\/library/, { timeout: 30_000 });

      // Navigate to a protected route — session should persist
      await page.goto('/account');
      await expect(page).toHaveURL(/\/account/, { timeout: 10_000 });

      // Navigate to another protected route — session should still persist
      await page.goto('/account/notifications');
      await expect(page).toHaveURL(/\/account\/notifications/, {
        timeout: 10_000,
      });

      // Session is not lost — we're not redirected to /login
      await expect(page).not.toHaveURL(/\/login/);
    });

    test('rejects duplicate registration', async ({ page }) => {
      await page.goto('/register');

      await page.fill('input[name="name"]', TEST_USER.name);
      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      await page.fill('input[name="confirmPassword"]', TEST_USER.password);
      await page.click('button[type="submit"]');

      await expect(page.locator('[role="alert"]')).toContainText(
        /already exists/i,
        { timeout: 10_000 }
      );
    });

    test('rejects wrong password', async ({ page }) => {
      await page.goto('/login');

      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', 'WrongPassword123!');
      await page.click('button[type="submit"]');

      await expect(page.locator('[role="alert"]')).toBeVisible({
        timeout: 10_000,
      });
      await expect(page).toHaveURL(/\/login/);
    });
  });
