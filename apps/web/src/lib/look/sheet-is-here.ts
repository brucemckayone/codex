/**
 * In the browser, a stylesheet's file is in before the page that needs it is
 * drawn. The layout's `<link>` then finds it there and nothing is seen bare:
 * coming from the studio, or onto a page whose own sheet is new to this visit.
 * On the server, and for a sheet the page already has, there is nothing to wait for.
 *
 * It is only fetched here (`preload`), never applied: until the move is made,
 * the page they are leaving keeps its own dress.
 *
 * It answers the address to link, which is not always the one asked for. A
 * preload that failed (one dropped request, on a train) is final for its
 * address: Chromium and WebKit both hand that failure to the `<link>` too,
 * and to every one after it, without asking again. So it is asked for once
 * more by an address of its own, and the layout links the one that came.
 */
import { browser } from '$app/environment';

const asked = new Map<string, Promise<string>>();
/**
 * As long as a page may be kept waiting. A line that stalls says neither that
 * it came nor that it failed: the page is drawn, and its `<link>` takes up the
 * same request, still on its way.
 */
const LONGEST_MS = 3000;
/**
 * A sheet's address without its build's mark (`look.etltfc5n.css`). The server's
 * build and the browser's each name the same sheet differently, and the page
 * keeps the server's link (`card-styles/stylesheets.ts` says why): asked for by
 * its whole address, one that dressed the page already was fetched again, and
 * the page waited for it before anything in it worked.
 */
const unmarked = (href: string) => href.replace(/\.[\w-]+\.css$/, '.css');
/** Counts every address made up here: none is ever used twice. */
let again = 0;

const fetched = (href: string) =>
  new Promise<boolean>((done) => {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'style';
    link.href = href;
    link.onload = () => done(true);
    link.onerror = () => done(false);
    setTimeout(() => done(true), LONGEST_MS);
    document.head.appendChild(link);
  });

async function bring(url: string): Promise<string> {
  if (await fetched(url)) return url;
  const second = `${url}?again=${++again}`;
  if (await fetched(second)) return second;
  // Not worth a page that never comes: the `<link>` tries once more itself,
  // and the next page that needs it starts afresh.
  asked.delete(url);
  return `${url}?again=${++again}`;
}

export function sheetIsHere(url: string): string | Promise<string> {
  if (!browser) return url;
  const before = asked.get(url);
  if (before) return before;
  const name = unmarked(new URL(url, location.href).href);
  if (
    [...document.styleSheets].some(
      (sheet) => sheet.href && unmarked(sheet.href) === name
    )
  ) {
    return url;
  }
  const wait = bring(url);
  asked.set(url, wait);
  return wait;
}
