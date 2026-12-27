/**
 * Joining asks what the page reads of them again, and the page may become
 * another one where it stands: the front page For you, a visitor's Explore the
 * one inside. No navigation brings them to its top, so they stayed two
 * screens down a page they had not seen. A piece stays the page it was, and
 * they stay where they are on it.
 *
 * Told by the page that stands and not by the address, which is the same.
 */

/** Which page it is: its root's own classes, without what says how it stands. */
const pageNow = () =>
  document
    .querySelector('.dr-page')
    ?.className.split(/\s+/)
    .filter((name) => !name.includes('--'))
    .join(' ');

/** Nobody waits longer than this for what they pressed. */
const WAITS_MS = 15_000;
/** The Menu goes Back as it shuts, a moment after it was told. */
const BACK_MS = 1000;

export interface Turning {
  /** It did not get through: the page stays. */
  forget(): void;
  /** The Menu shuts now, by going Back, which would put them down the page again. */
  menuShuts(): void;
}

/** From the press: once the page is another one, its top, and the focus in it. */
export function topOfAnotherPage(): Turning {
  const was = pageNow();
  const at = location.pathname;
  let turned = false;

  function top() {
    if (!turned || location.pathname !== at) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    const main = document.querySelector<HTMLElement>('#main-content');
    if (!main) return;
    if (!main.hasAttribute('tabindex')) {
      main.tabIndex = -1;
      main.addEventListener('blur', () => main.removeAttribute('tabindex'), {
        once: true,
      });
    }
    main.focus({ preventScroll: true });
  }

  const watch = new MutationObserver(() => {
    const now = pageNow();
    if (location.pathname !== at) return forget();
    if (!now || now === was) return;
    forget();
    turned = true;
    top();
  });
  watch.observe(document.body, { childList: true, subtree: true });
  const late = setTimeout(forget, WAITS_MS);
  function forget() {
    clearTimeout(late);
    watch.disconnect();
  }

  return {
    forget,
    menuShuts() {
      const listening = new AbortController();
      window.addEventListener('popstate', top, {
        once: true,
        signal: listening.signal,
      });
      setTimeout(() => listening.abort(), BACK_MS);
    },
  };
}
