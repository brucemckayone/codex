/**
 * A test double for `$app/state`'s `page.state` and `$app/navigation`'s
 * `pushState` (Codex-4mxee.10.6): the immersive view pushes its history
 * step, and a test presses Back (`back()`) to watch it close.
 */
const held = $state<{ state: App.PageState }>({ state: {} });

export const page = {
  get state() {
    return held.state;
  },
  get url() {
    return new URL(
      'http://of-blood-and-bones.lvh.me:3000/content/the-long-exhale'
    );
  },
};

export function pushState(_url: string, next: App.PageState): void {
  held.state = next;
}

/** Back: the step before (no immersive). */
export function back(): void {
  held.state = {};
}
