/**
 * The one space that has a look of its own, worn for one test.
 *
 * The seed gives `of-blood-and-bones` today's look, and every other spec reads
 * it in that, so the saved brand can't be changed while they run. What the APP
 * is told is changed instead: the brand's fine tuning comes with the page as
 * text, and where the app reads that very text it finds the look in it too.
 * From there on all of it is the app's own doing. What the SERVER drew is
 * today's page, so nothing here can say anything of the first paint.
 *
 * Not by handing the browser a changed document: Chrome then takes the page
 * for one from outside and loads none of our scripts from this machine
 * (GitHub, 29 December 2026: the page was told, and nobody was there to hear).
 */
import { expect, type Page } from '@playwright/test';
import { E2E_BASE_URL, orgUrl } from './origin';

/** The brand's stored overrides in the page's data: a JSON string. */
const SAVED = /brandFineTune:\{tokenOverrides:("(?:[^"\\]|\\.)*")/;

type Told = Window & { __toldTheLook?: number };

/** From here on every page this browser opens in the space is in the new look. */
export async function wearTheNewLook(page: Page): Promise<void> {
  const address = orgUrl(E2E_BASE_URL, 'of-blood-and-bones', '/');
  const html = await (await page.request.get(address)).text();
  const saved = SAVED.exec(html)?.[1];
  if (!saved) {
    const at = html.indexOf('brandFineTune');
    throw new Error(
      `the space's page carries no fine tuning to put the look in: ${at < 0 ? 'it names none' : html.slice(at, at + 200)}`
    );
  }
  await page.addInitScript((text: string) => {
    const read = JSON.parse;
    JSON.parse = (said, ...more) => {
      const map = read(said, ...more);
      if (said !== text) return map;
      const at = window as unknown as Told;
      at.__toldTheLook = (at.__toldTheLook ?? 0) + 1;
      return { ...map, 'org-look': 'drawn' };
    };
  }, JSON.parse(saved));
}

/** It is drawn: without this a page of today's would pass for one of the look's. */
export async function isInTheNewLook(page: Page): Promise<void> {
  await expect
    .poll(
      () => page.evaluate(() => (window as unknown as Told).__toldTheLook ?? 0),
      { message: 'the app never read the brand it was to find the look in' }
    )
    .toBeGreaterThan(0);
  await expect(page.locator('.org-layout')).toHaveAttribute(
    'data-look',
    'drawn'
  );
}
