/**
 * Reactive test double for `$app/state` and the shallow-routing calls the
 * peek makes (Codex-4mxee.10.15): `page.state` reads `$state`, and
 * `pushState` / `replaceState` set it as Kit's do, so the host's
 * `page.state.frame === 'piece'` follows a press as it does in the app.
 * Not a `*.test.*` file, so never collected as a suite.
 */

const here = $state<{ url: URL; state: Record<string, unknown> }>({
  url: new URL('http://of-blood-and-bones.lvh.me/watch'),
  state: {},
});

export const page = {
  get url() {
    return here.url;
  },
  get state() {
    return here.state;
  },
};

/** The history entry's state, as `pushState(url, state)` leaves it. */
export function setPageState(state: Record<string, unknown>): void {
  here.state = state;
}
