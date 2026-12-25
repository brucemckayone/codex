/**
 * In the browser, a stylesheet's file is in before the page that needs it is
 * drawn. The layout's `<link>` then finds it there and nothing is seen bare:
 * coming from the studio, or onto a page whose own sheet is new to this visit.
 * On the server, and for a sheet the page already has, there is nothing to wait for.
 *
 * It is only fetched here (`preload`), never applied: until the move is made,
 * the page they are leaving keeps its own dress.
 */
import { browser } from '$app/environment';

const asked = new Map<string, Promise<void>>();

export function sheetIsHere(url: string): Promise<void> | undefined {
  if (!browser) return;
  const href = new URL(url, location.href).href;
  if ([...document.styleSheets].some((sheet) => sheet.href === href)) return;
  let wait = asked.get(href);
  if (!wait) {
    wait = new Promise((done) => {
      const link = document.createElement('link');
      link.rel = 'preload';
      link.as = 'style';
      link.href = href;
      // One that cannot be read is not worth a page that never comes.
      link.onload = () => done();
      link.onerror = () => {
        asked.delete(href);
        done();
      };
      document.head.appendChild(link);
    });
    asked.set(href, wait);
  }
  return wait;
}
