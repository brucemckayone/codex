/**
 * What the browser's own entry says is open on it. `page.state` says the same,
 * but is empty when a page has just been loaded again: Kit fills it only as
 * they move.
 */
export const entry = (): App.PageState =>
  (history.state?.['sveltekit:states'] as App.PageState | undefined) ?? {};
