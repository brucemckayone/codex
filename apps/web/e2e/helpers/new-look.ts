/**
 * The one space that has a look of its own, worn for one test.
 *
 * The seed gives `of-blood-and-bones` today's look, and every other spec reads
 * it in that, so the saved brand can't be changed while they run. What a page
 * is told is changed instead: the brand's own key in the data that comes with
 * the document, before the browser reads it. From there on it is the app's own
 * doing, and it draws the page itself. What the SERVER drew is today's page,
 * so nothing here can say anything of the first paint.
 */
import { expect, type Page } from '@playwright/test';

/** The brand's stored overrides in the page's data: a JSON string, or null. */
const SAVED =
  /brandFineTune:(?:null|\{tokenOverrides:("(?:[^"\\]|\\.)*"|null))/g;

const drawn = (said: string, saved: string | undefined): string => {
  // No brand saved at all: then there is no map to put it in.
  if (!saved) return said;
  const map: Record<string, unknown> =
    saved === 'null' ? {} : JSON.parse(JSON.parse(saved));
  const next = JSON.stringify(
    JSON.stringify({ ...map, 'org-look': 'drawn' })
  ).replaceAll('<', '\\u003C');
  return `brandFineTune:{tokenOverrides:${next}`;
};

/** From here on every document this page opens in the space is in the new look. */
export async function wearTheNewLook(page: Page): Promise<void> {
  await page.route(
    (url) => url.hostname.startsWith('of-blood-and-bones.'),
    async (route) => {
      if (route.request().resourceType() !== 'document') {
        await route.fallback();
        return;
      }
      const response = await route.fetch({ maxRedirects: 0 });
      const html = await response.text();
      await route.fulfill({ response, body: html.replace(SAVED, drawn) });
    }
  );
}

/** It is drawn: without this a page of today's would pass for one of the look's. */
export async function isInTheNewLook(page: Page): Promise<void> {
  await expect(page.locator('.org-layout')).toHaveAttribute(
    'data-look',
    'drawn'
  );
}
