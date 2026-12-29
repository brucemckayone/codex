/**
 * Where a page lands (`src/lib/motion/where-a-page-lands`), one test for each
 * rule. The root layout decides it for every page of the app, so a page of the
 * platform and one of a space stand here for all; the studio's is in
 * `../studio/navigation.spec.ts`.
 *
 * Owner, 2026-12-28: "Ensuring we are at the top when it's right [...] some
 * times I'm in the middle of page when I shouldn't be. Or the bottom."
 */
import { expect, test } from '@playwright/test';
import { E2E_BASE_URL, orgUrl } from '../helpers/origin';
import { loginAsSeedViewer } from '../helpers/seed-auth';
import {
  follow,
  layPartUnderPointer,
  makeTall,
  partIsUnderPointer,
  seenAt,
  standAt,
} from '../helpers/where-it-lands';

const space = (path: string) =>
  orgUrl(E2E_BASE_URL, 'of-blood-and-bones', path);

for (const [name, from, to] of [
  ['of the platform', `${E2E_BASE_URL}/about`, '/terms'],
  ['of a space', space('/explore'), '/pricing'],
] as const) {
  test(`a new page ${name} is at its top the first time it is seen, with a link to a part under the pointer too`, async ({
    page,
  }) => {
    await page.goto(from);
    await makeTall(page);
    await layPartUnderPointer(page);
    await standAt(page, 2300);
    await follow(page, to);
    expect(await seenAt(page)).toEqual([0]);
    expect(await partIsUnderPointer(page)).toBe(true);
    // And Back is where they were, at once.
    const was = await page.title();
    await page.goBack();
    await expect.poll(() => page.title()).not.toBe(was);
    expect(await seenAt(page)).toEqual([2300]);
  });
}

test('Back finds its place on a page that grows late, and leaves alone who moves by themselves', async ({
  page,
}) => {
  await page.goto(space('/explore'));
  await makeTall(page);
  // The page as it is while its last parts are still coming.
  const comeBackShort = async () => {
    await standAt(page, 2300);
    await follow(page, '/pricing');
    await page.evaluate(() => {
      const short = document.createElement('style');
      short.id = 'short';
      short.textContent =
        '#main-content { flex: none !important; min-height: 0 !important; height: 1400px !important; overflow: clip !important }';
      document.head.append(short);
    });
    const was = await page.title();
    await page.goBack();
    await expect.poll(() => page.title()).not.toBe(was);
    // Late: whatever asks as the page is drawn has asked by now, in vain.
    await page.waitForTimeout(400);
    const clipped = await page.evaluate(() => scrollY);
    expect(clipped, 'it is too short for their place').toBeLessThan(2300);
    expect(clipped, 'and as near to it as it can be').toBeGreaterThan(300);
    return clipped;
  };
  const grows = () =>
    page.evaluate(() => document.getElementById('short')?.remove());
  const y = () => page.evaluate(() => Math.round(scrollY));

  await comeBackShort();
  await grows();
  await expect.poll(y).toBe(2300);

  const clipped = await comeBackShort();
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, -120);
  await expect.poll(y).toBeLessThan(clipped);
  await grows();
  await page.waitForTimeout(500);
  expect(await y()).toBeLessThan(clipped);
});

test('a link that keeps the place keeps it, to another address too', async ({
  page,
}) => {
  await page.goto(space('/explore'));
  await makeTall(page);
  await standAt(page, 1500);
  await follow(page, '/pricing', { 'data-sveltekit-noscroll': '' });
  expect(await seenAt(page)).toEqual([1500]);
});

test('a link to a part of another page goes there, with no stop at the top and no ride', async ({
  page,
}) => {
  await page.goto(space('/explore'));
  await makeTall(page);
  await layPartUnderPointer(page);
  // The part is far down.
  await page.addStyleTag({
    content: '#pricing-hero-title { margin-top: 2500px !important }',
  });
  await standAt(page, 900);
  await follow(page, '/pricing#pricing-hero-title');
  const seen = await seenAt(page);
  expect(await partIsUnderPointer(page)).toBe(true);
  expect(seen.at(-1)).toBeGreaterThan(2000);
  expect(seen).not.toContain(0);
  // From where they were, at most: a ride has a dozen places on its way.
  expect(seen.length).toBeLessThanOrEqual(2);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('a sheet leaves the page behind it where it is, and so does Back', async ({
    page,
  }) => {
    await loginAsSeedViewer(page, { navigateTo: null });
    await page.goto(space('/watch'));
    await makeTall(page);
    await page.addStyleTag({
      content: '#main-content { padding-top: 1200px !important }',
    });
    // The dock takes a press: the page answers, and so does a card.
    await expect(page.locator('.dock[data-ready]')).toBeVisible();
    const card = page.locator('#main-content a.sc__link').first();
    await card.evaluate((link) =>
      link.scrollIntoView({ block: 'center', behavior: 'instant' })
    );
    const y = () => page.evaluate(() => Math.round(scrollY));
    const was = await y();
    expect(was, 'the page has a place to lose').toBeGreaterThan(400);
    await card.click();
    await expect(page.locator('[data-piece-peek]')).toBeVisible();
    expect(await y()).toBe(was);
    await page.goBack();
    await expect(page.locator('[data-piece-peek]')).toHaveCount(0);
    expect(await y()).toBe(was);
  });
});
