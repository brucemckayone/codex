/**
 * Whether a side panel is drawn at the window's right edge (from 1280), for
 * the action bar, which centres beside it, and for Up next, which then lays
 * itself over it rather than moving the page aside (Codex-4mxee.10.18).
 *
 * ONE WRITER: `SidePanelPage`, while it draws a panel. A page used to say so
 * itself, in its bar tools (`pane`), apart from drawing the panel: the two
 * could disagree, and on 2026-12-21 they did (the library said it had a
 * panel at the right edge while its grid had centred it away from there,
 * and the bar overlapped it). Now the flag is the panel's own, and
 * `check-side-panel.mjs` fails any other caller of `claimSidePanel`.
 *
 * Claimed in an effect, which never runs on the server, so this module-level
 * value stays empty during SSR and is never shared between requests (as
 * `bar-tools.svelte.ts`).
 */
let shownBy = $state<symbol | null>(null);

/** Hold the flag while `shown()` is true and the caller is mounted. */
export function claimSidePanel(shown: () => boolean): void {
  const owner = Symbol('side-panel');
  $effect(() => {
    if (shown()) shownBy = owner;
    else if (shownBy === owner) shownBy = null;
  });
  $effect(() => () => {
    if (shownBy === owner) shownBy = null;
  });
}

/** Whether a page draws a side panel now (from 1280). */
export function sidePanelShown(): boolean {
  return shownBy !== null;
}
