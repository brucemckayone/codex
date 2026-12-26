import { expect, test } from '@playwright/test';

/**
 * Minimal E2E Tests
 */

test.describe('Homepage', () => {
  test('should load the homepage successfully', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Revelations/);
  });
});

test.describe('API Health Check', () => {
  test('should return healthy status', async ({ request }) => {
    const response = await request.get('/api/health');
    expect(response.ok()).toBeTruthy();
    expect(response.status()).toBe(200);
  });
});

/**
 * With no line the browser puts its own page in the place of ours, and stops
 * what is playing. Our Kit patch and `$lib/client/no-line` keep the page
 * (Codex-bcc8q). Only a real browser with its connection off can say so.
 */
test.describe('With no connection', () => {
  test('a link, Back and coming back to the tab leave the page where it is', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await expect(page.locator('.sidebar-rail[data-ready]')).toBeAttached();
    // Gone as soon as the browser loads any other page, its own included.
    await page.evaluate(() => {
      document.documentElement.dataset.same = '';
    });
    const same = page.locator('html[data-same]');
    const about = page.locator('footer a[href="/about"]');
    const again = page.getByRole('button', { name: 'Try Again' });

    await context.setOffline(true);
    await about.click();
    await expect(again).toBeVisible();
    await expect(page).toHaveURL(/\/$/);

    await context.setOffline(false);
    await again.click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(again).toBeHidden();

    await context.setOffline(true);
    await page.evaluate(() => history.back());
    await expect(again).toBeVisible();
    await expect(page).toHaveURL(/\/about$/);

    // The layout asks again who they are, behind the page.
    const asked = page.waitForEvent('requestfailed', (request) =>
      request.url().includes('__data.json')
    );
    await page.evaluate(() => {
      // biome-ignore lint/suspicious/noDocumentCookie: the layout reads it so
      document.cookie = 'codex-session=x; path=/';
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await asked;
    await expect(page.locator('h1')).toBeVisible();
    await expect(same).toBeAttached();

    await context.setOffline(false);
  });

  // The browser says it is connected, and nothing comes: a hotel's wifi.
  test('a network that leads nowhere is no connection either', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await expect(page.locator('.sidebar-rail[data-ready]')).toBeAttached();
    await page.evaluate(() => {
      document.documentElement.dataset.same = '';
    });
    const again = page.getByRole('button', { name: 'Try Again' });

    await context.route('**/*', (route) => route.abort());
    await page.locator('footer a[href="/about"]').click();
    await expect(again).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('html[data-same]')).toBeAttached();

    // The page's scripts were asked for and did not come, and a browser asks
    // for each once: the page is loaded anew.
    await context.unroute('**/*');
    await again.click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.locator('h1')).toBeVisible();
  });
});
