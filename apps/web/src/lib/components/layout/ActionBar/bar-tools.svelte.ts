/**
 * A page's own tools in the desktop's action bar (Codex-4mxee.6.2; prototype
 * H, kit/side.js `toolsHtml`): For you's halves (For me, From the org, and
 * how many came in since your last visit); a topic's page puts its jumps there (the topic itself, its portals, its makers,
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
}

export interface BarTools {
  /** The bar's name for them ("On this page"). */
  label: string;
  jumps: BarJump[];
  /** The jump you are at (a target), marked. */
  current: string | null;
  /**
   * A jump of its own after a rule, never marked: For you's "3 new", to
   * what came in since your last visit (prototype H's `sd-tool`).
   */
  more?: BarJump | null;
  /** Search's name here ("Search Ritual"); null keeps "Search everything". */
  searchLabel: string | null;
}

let claimed = $state<{ owner: symbol; tools: BarTools } | null>(null);

/** The page's tools, while it is mounted. `get` is read in an effect. */
export function claimBarTools(get: () => BarTools): void {
  const owner = Symbol('bar-tools');
  $effect(() => {
    claimed = { owner, tools: get() };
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
