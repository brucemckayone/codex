/**
 * A page's own tools in the desktop's action bar (Codex-4mxee.6.2; prototype
 * H, kit/side.js `toolsHtml`): For you's halves (For me, From the org, and
 * how many came in since your last visit, a link to New since); a topic's page puts its jumps there (the topic itself, its portals, its makers,
 * everything), the part you are in marked, and its search says "Search
 * <topic>". The page claims the tools while it is mounted; the bar draws
 * them.
 *
 * Claimed in an effect, which never runs on the server, so this module-level
 * value stays empty during SSR and is never shared between requests (as the
 * banner slot's registry, `dock-banner.svelte.ts`).
 */

export interface BarJump {
  /** The element id the jump scrolls to (its first heading takes the focus). */
  target: string;
  label: string;
  /**
   * A place of its own rather than a part of this page: the jump is a link,
   * marked as the page you are on (Your library's parts, Codex-4mxee.7.2;
   * prototype H, kit/library.js `libNav`).
   */
  href?: string;
  /** How many it holds, quiet after its name. */
  count?: number;
  /** Nothing there under the filters: drawn, but not a way anywhere. */
  disabled?: boolean;
  /**
   * The link takes the place of this page in the history rather than adding
   * one: moving between a library's parts, so Back returns to the whole.
   */
  replace?: boolean;
}

/**
 * A button of the page's own that opens something over the page: the kind
 * views' Topic and Filters (prototype H, kit/side.js `toolsHtml`), drawn in
 * the bar below 1280, where the side panel is not.
 */
export interface BarAction {
  id: string;
  label: string;
  /** The accessible name, where the words alone undersell it ("Filters, 2 on"). */
  ariaLabel?: string;
  icon: 'topics' | 'filters';
  /** How many are on, drawn as a badge (Filters). */
  count?: number;
  open: boolean;
  onclick: () => void;
}

export interface BarTools {
  /** The bar's name for them ("On this page"). */
  label: string;
  jumps: BarJump[];
  /** The jump you are at (a target), marked. */
  current: string | null;
  /**
   * A link of its own after a rule, never marked: For you's "3 new", to the
   * New since page (Codex-4mxee.10.5; prototype H's `sd-tool`, `data-go="new"`).
   */
  more?: { label: string; href: string } | null;
  /** Topic and Filters, below 1280 (where the side panel is not). */
  actions?: BarAction[];
  /**
   * One tap to a page of its own, after a rule: Portals' "Next: <practice>",
   * the next practice of the portal you are walking (prototype H, kit/side.js
   * `toolsHtml`, `sd-go`). A link, with a play mark.
   */
  go?: { label: string; href: string } | null;
  /**
   * The page has a side panel at the window's right edge from 1280: the bar
   * centres on what is left of the page beside it.
   */
  pane?: boolean;
  /** Search's name here ("Search Ritual"); null keeps "Search everything". */
  searchLabel: string | null;
}

let claimed = $state<{ owner: symbol; tools: BarTools } | null>(null);

/**
 * The page's tools, while it is mounted. `get` is read in an effect; null
 * gives the bar back (the Portals page with no next practice: H's bar then
 * holds only what plays and Search).
 */
export function claimBarTools(get: () => BarTools | null): void {
  const owner = Symbol('bar-tools');
  $effect(() => {
    const tools = get();
    if (tools) claimed = { owner, tools };
    else if (claimed?.owner === owner) claimed = null;
  });
  $effect(() => () => {
    if (claimed?.owner === owner) claimed = null;
  });
}

/** What the bar holds for the page now, if anything. */
export function barTools(): BarTools | null {
  return claimed?.tools ?? null;
}

/** Scroll to a jump's part, and give its heading the focus. */
export function jumpTo(target: string, instant: boolean): void {
  const part = document.getElementById(target);
  if (!part) return;
  part.scrollIntoView({
    block: 'start',
    behavior: instant ? 'auto' : 'smooth',
  });
  const heading = part.querySelector<HTMLElement>('h1, h2') ?? part;
  if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}
