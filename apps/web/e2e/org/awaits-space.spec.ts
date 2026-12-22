/**
 * A part's count keeps its space (Org Home part 10.18, Codex-4mxee.10.18).
 *
 * Your library names each part with its count: "Your portals 1". The space is
 * the count's own (`{' '}` in the `Awaits` that draws it), so the label stays
 * bare while the count is read. In the 2026-12-21 pairs, a count that was in
 * at SSR drew as "Your portals1": the DOM held the space, but Chromium drew it
 * no box. Svelte re-inserts a hydrated `<svelte:element>` where it stands, and
 * Chromium, rebuilding the moved `display: contents` box, takes the space for
 * the start of a block. `Awaits` now draws a plain span or div, which hydrate
 * in place.
 *
 * Only a real browser lays text out, so this reads the page three ways:
 * - `textContent`, what the DOM holds;
 * - `innerText`, what is drawn (it leaves out a space with no box);
 * - the space's own box, from a Range over it.
 * The counts in at SSR are the case that broke, so it needs at least one,
 * read from the page as the server sent it: with none, it would prove nothing.
 *
 * WHERE IT RUNS. As moves.spec: a case in the E2E Web Tests job, at 1440,
 * as the seed's member (who follows Of Blood & Bones and has a portal).
 */
import { expect, test } from '@playwright/test';
import { E2E_BASE_URL, orgUrl } from '../helpers/origin';
import { loginAsSeedViewer } from '../helpers/seed-auth';

/** The seed's Of Blood & Bones: viewer@test.com follows it, so is inside. */
const ORG = 'of-blood-and-bones';

test.describe("A library part's count", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('keeps its space after hydration: "Your portals 1", read, drawn and boxed', async ({
    page,
  }) => {
    await loginAsSeedViewer(page, { navigateTo: null });
    const sent = await page.goto(orgUrl(E2E_BASE_URL, ORG, '/library'));
    expect(sent?.ok()).toBe(true);
    const html = (await sent?.text()) ?? '';

    // Hydrated (a client-only mark), and every part's count in.
    await expect(page.locator('[data-library][data-ready]')).toHaveCount(1);
    await expect(page.locator('h2.lb-h .awaits[aria-busy="true"]')).toHaveCount(
      0
    );

    const read = await page.evaluate((sentHtml) => {
      const atSsr = [
        ...new DOMParser()
          .parseFromString(sentHtml, 'text/html')
          .querySelectorAll('h2.lb-h'),
      ]
        .filter((h) => h.querySelector('.awaits[aria-busy="false"] .lb-h__n'))
        .map((h) => h.id);
      const heads = [...document.querySelectorAll('h2.lb-h')].flatMap((h) => {
        const count = h.querySelector('.lb-h__n');
        if (!(count instanceof HTMLElement) || !(h instanceof HTMLElement))
          return [];
        let space = count.previousSibling;
        while (space && space.nodeType === Node.COMMENT_NODE)
          space = space.previousSibling;
        let box = 0;
        if (space?.nodeType === Node.TEXT_NODE) {
          const range = document.createRange();
          range.selectNodeContents(space);
          box =
            range.getClientRects().length > 0
              ? range.getBoundingClientRect().width
              : 0;
        }
        return [
          {
            id: h.id,
            held: (h.textContent ?? '').trim().replace(/\s+/g, ' '),
            drawn: h.innerText.trim(),
            space:
              space?.nodeType === Node.TEXT_NODE ? space.textContent : null,
            box,
          },
        ];
      });
      return { atSsr, heads };
    }, html);

    expect(
      read.atSsr.length,
      'no part had its count in at SSR, so this proves nothing'
    ).toBeGreaterThan(0);
    expect(read.heads.length).toBeGreaterThan(0);
    for (const id of read.atSsr)
      expect(read.heads.map((h) => h.id)).toContain(id);

    for (const head of read.heads) {
      const where = `${head.held} (${head.id}${read.atSsr.includes(head.id) ? ', in at SSR' : ''})`;
      expect(head.held, where).toMatch(/^\S.* \d+$/);
      expect(head.space, where).toBe(' ');
      expect(head.drawn, `${where}: drawn as "${head.drawn}"`).toBe(head.held);
      expect(head.box, `${where}: the space's box`).toBeGreaterThan(0);
    }
  });
});
