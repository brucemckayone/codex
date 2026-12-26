/**
 * What a sheet over the org's page covers: the page (and the link that skips
 * to it), its footer and the phone's bars. While one is open they are `inert`, so Tab and a screen
 * reader stay inside it, as its `aria-modal` says.
 *
 * Counted by who holds it: a search result opens its piece as a peek, so the
 * search screen lets go as the peek takes hold, in either order. The page is
 * live again only once nobody holds it.
 *
 * The sidebar is not covered: from 1024 up it stands beside the search
 * screen, live, and a phone has none. (`dr-`: a look's own bars, `$lib/look`.)
 */
const COVERED =
  '.skip-link, .org-main, .org-footer, .action-bar, .dock, .frame-top, .dr-bar, .dr-foot, .vb, .vf';

const holders = new Set<string>();

export function coverFrame(holder: string, on: boolean): void {
  if (on) holders.add(holder);
  else holders.delete(holder);
  for (const el of document.querySelectorAll(COVERED)) {
    el.toggleAttribute('inert', holders.size > 0);
  }
}
