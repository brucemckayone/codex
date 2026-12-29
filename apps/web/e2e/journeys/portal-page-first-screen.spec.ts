/**
 * A PORTAL'S PAGE SHOWS HOW TO BEGIN, WHOEVER LOOKS.
 *
 * On 29 December 2026 everybody signed in who opened a portal's page saw its
 * title and nothing else: the opening words, the price and the buy button were
 * gone. The look's small player and the page both called something `.small`,
 * and only a member has the player's styles there. A visitor saw all of it, and
 * so did every check, because each of them had walked as a visitor.
 *
 * So it is asked of both, at a phone's width and a desk's, by its address and
 * by a link to it. `$lib/look/sheets-apart.test.ts` holds the names apart; this
 * is what a person sees.
 */
import { expect, type Page, test } from '@playwright/test';
import { journeyFixture, journeyUrl, orgUrl } from '../helpers/journeys';
import { isInTheNewLook, wearTheNewLook } from '../helpers/new-look';
import { loginAsSeedViewer } from '../helpers/seed-auth';

/** It can be bought, and the seeded viewer does not own it: who does is sent inside. */
const PORTAL = journeyFixture('of-blood-and-bones', 'ancestral-threads');
const HERE = new RegExp(`/journeys/${PORTAL.pageSlug}$`);

async function firstScreenIsWhole(page: Page): Promise<void> {
  await expect(page).toHaveURL(HERE);
  await isInTheNewLook(page);
  const sales = page.locator('#main-content');
  // By its role: the page they left lies over it for a moment, and is read by nobody.
  await expect(sales.getByRole('heading', { level: 1 })).toBeInViewport();
  // Nobody scrolls: what is in view from here on is the first screen.
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  const begin = sales.getByRole('link', { name: /^Begin.*£/ }).first();
  await expect(begin).toBeInViewport({ ratio: 1 });
  await expect(sales.locator('.lede p').first()).toBeInViewport({ ratio: 1 });
  // It is what a press there meets, not something over it.
  await begin.click({ trial: true });
}

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test.describe(`the first screen of a portal's page at ${width}`, () => {
    test.use({ viewport: { width, height } });

    for (const [who, from] of [
      // Portals is a member's page. A visitor meets them on the front page.
      ['a member who does not own it', '/portals'],
      ['a visitor', '/'],
    ] as const) {
      test(`${who} sees the opening words, the price and the buy button`, async ({
        page,
        baseURL,
      }) => {
        await wearTheNewLook(page);
        if (who !== 'a visitor') {
          await loginAsSeedViewer(page, { navigateTo: null });
        }
        await page.goto(journeyUrl(baseURL as string, PORTAL));
        await firstScreenIsWhole(page);

        await page.goto(orgUrl(baseURL as string, PORTAL.org, from));
        await isInTheNewLook(page);
        // The page has what a press needs: Kit has it.
        await page.waitForFunction(
          () => history.scrollRestoration === 'manual'
        );
        await page
          .locator(`#main-content a[href$="/journeys/${PORTAL.pageSlug}"]`)
          .filter({ visible: true })
          .first()
          .click();
        await firstScreenIsWhole(page);
      });
    }
  });
}
