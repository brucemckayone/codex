/**
 * What opens the search screen (Codex-4mxee.7.1), kept apart from the screen
 * itself so the frame can open it before its code is in (Codex-4mxee.10.18
 * step 6, `SearchScreenHost`): the same buttons, the same keys, the same
 * button a key grows it out of, read by the frame and the screen alike.
 */

/**
 * Every Search button: the action bar's, the dock's, the sidebar's; and a
 * look's own frame's (`$lib/look`), which say which of the three they are.
 */
export const SEARCH_BUTTONS =
  '.action-bar__search, .dock__search, .rail-search-btn, [data-seek]';

/** The one that looks through everything, wherever it is pressed: the sidebar's. */
export const SEARCH_EVERYTHING = '.rail-search-btn, [data-seek="panel"]';

/** The Search button a key opens it from: the bar's or the sidebar's on a desktop, the dock's on a phone (a visitor's has it in its bar). */
export function shownSearchButton(wide: boolean): Element | null {
  const selector = wide
    ? '.action-bar__search, .rail-search-btn, [data-seek="bar"], [data-seek="panel"]'
    : '.dock__search, [data-seek="dock"], [data-seek="bar"]';
  return (
    [...document.querySelectorAll(selector)].find(
      (el) => el.getClientRects().length > 0
    ) ?? null
  );
}

/** A key that opens it: `/` outside a field, or Cmd/Ctrl+K anywhere. */
export function opensSearch(event: KeyboardEvent): boolean {
  const mod = event.metaKey || event.ctrlKey;
  const active = document.activeElement;
  const typing =
    active instanceof HTMLElement &&
    (/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) ||
      active.isContentEditable);
  return (
    (event.key === '/' && !typing && !mod && !event.altKey) ||
    (mod && event.key.toLowerCase() === 'k')
  );
}

/**
 * The press that opened the screen before its code was in: the button it
 * grows out of (and that says where it looks), and when.
 */
export interface EarlyPress {
  el: Element | null;
  at: number;
}
