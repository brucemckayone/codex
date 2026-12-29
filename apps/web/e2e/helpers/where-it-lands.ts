/**
 * Where a page is, frame by frame as people see it, while they move to it and
 * back. Only a real browser can say: jsdom has no scroll, and Kit, the view
 * transitions and the browser each have a hand in it.
 *
 * A frame is noted once it is ON the screen (a message sent in a frame is
 * heard after it was painted), so a place that was only passed through before
 * the paint is not counted, and one that anybody could have seen is.
 */
import { expect, type Page } from '@playwright/test';

interface Seen {
  title: string;
  y: number;
}
type Watched = Window & { __seen: Seen[] };

/** Where the pointer is as it presses {@link follow}'s link, and stays. */
const AT = { x: 220, y: 320 };

/** Every page as tall as any, so that there is a place to lose. */
export async function makeTall(page: Page): Promise<void> {
  // Kit has the page, and takes a press on a link.
  await page.waitForFunction(() => history.scrollRestoration === 'manual');
  await page.addStyleTag({
    content: '#main-content { min-height: 4000px !important }',
  });
  await page.evaluate(() => {
    const seen: Seen[] = [];
    (window as unknown as Watched).__seen = seen;
    const painted = new MessageChannel();
    painted.port1.onmessage = () => {
      const now = { title: document.title, y: Math.round(scrollY) };
      const last = seen.at(-1);
      if (last?.title !== now.title || last.y !== now.y) seen.push(now);
    };
    const frame = () => {
      painted.port2.postMessage(0);
      requestAnimationFrame(frame);
    };
    frame();
  });
}

/** Straight there, as somebody who has stopped scrolling. */
export async function standAt(page: Page, y: number): Promise<void> {
  await page.evaluate(
    (top) => window.scrollTo({ top, behavior: 'instant' }),
    y
  );
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
}

/** A press of the mouse on a link to there: the test's own, over the page. */
export async function follow(
  page: Page,
  href: string,
  says: Record<string, string> = {}
): Promise<void> {
  const was = await page.title();
  await page.evaluate(
    ([to, more, at]) => {
      const link = document.createElement('a');
      link.href = to;
      for (const [name, value] of Object.entries(more))
        link.setAttribute(name, value);
      link.style.cssText = `position:fixed;z-index:99999;width:80px;height:40px;left:${at.x - 40}px;top:${at.y - 20}px`;
      document.body.append(link);
      // It goes as it is pressed: what is under the pointer then is the page's.
      link.addEventListener('click', () => setTimeout(() => link.remove()));
    },
    [href, says, AT] as const
  );
  await page.mouse.click(AT.x, AT.y);
  await expect.poll(() => page.title()).not.toBe(was);
}

/** The places the page that is there now was seen at, in turn. */
export async function seenAt(page: Page): Promise<number[]> {
  // Longer than a glide, and than what Kit does after the page is drawn.
  await page.waitForTimeout(700);
  return page.evaluate(() => {
    const seen = (window as unknown as Watched).__seen;
    const from = seen.findLastIndex(({ title }) => title !== document.title);
    return seen.slice(from + 1).map(({ y }) => y);
  });
}

/**
 * The skip link, which every page has, lies unseen over all of the window: so
 * a link to a part of the page is under the pointer wherever that is. The root
 * glides then (`base.css`), and a move must not.
 */
export async function layPartUnderPointer(page: Page): Promise<void> {
  await page.addStyleTag({
    content:
      '.skip-link { position: fixed !important; inset: 0 !important; z-index: 99998 !important; transform: none !important; opacity: 0 !important }',
  });
}

/** It is under the pointer now: without that, a test of it says nothing. */
export const partIsUnderPointer = (page: Page): Promise<boolean> =>
  page.evaluate(() => !!document.querySelector('.skip-link:hover'));
