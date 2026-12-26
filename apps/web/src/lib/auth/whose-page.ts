/**
 * Whose page is this? (Codex-8edn4)
 *
 * A browser that goes Back shows its own copy of a page and asks nobody. So
 * somebody signed out, went Back, and the page stood there with their name and
 * what they have, for whoever sits down next. The session's cookie is closed
 * to our pages; `codex-who` says who is signed in, and every page says whom it
 * was made for. Where the two differ, it is asked for anew.
 *
 * The first look is taken in the head of every page (`app.html`), before it is
 * painted, on the way Back alone: an ordinary visit is never held up, and what
 * is asked for anew comes as a reload, so it cannot go round. This is the same
 * for a page the server did not draw (the studio), and for a tab that comes to
 * the front, which asks the server before it does anything: a film that plays
 * is not stopped for a cookie that is missing.
 */
import { COOKIES } from '@codex/constants';

/** The name of the page's own word for it, which `app.html` reads. */
export const WHO_META = COOKIES.WHO_NAME;

/** Who is signed in, by the browser's cookie; null: nobody. */
export function whoIsHere(cookies: string): string | null {
  const start = `${COOKIES.WHO_NAME}=`;
  const said = cookies.split('; ').find((one) => one.startsWith(start));
  return said?.slice(start.length) || null;
}

/** The browser brought this page back, and did not ask for it. */
const isBroughtBack = (): boolean =>
  (
    performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined
  )?.type === 'back_forward';

/** Nothing of a page that is not theirs is seen while it is asked for anew. */
export function askAnew(): void {
  document.documentElement.style.display = 'none';
  location.reload();
}

/**
 * As the page begins, for one the server did not draw: its head had nothing to
 * say, for whom it was made is only known here.
 */
export function lookOnTheWayBack(madeFor: string | undefined): void {
  if (madeFor && isBroughtBack() && whoIsHere(document.cookie) !== madeFor) {
    askAnew();
  }
}
