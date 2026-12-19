/**
 * `$app/state` for a test that moves the router: `navigating.to` is state,
 * so the effects reading it run again when a test sets it.
 */
export const navigating = $state<{ to: { url: URL } | null }>({ to: null });

export const page = { url: new URL('http://of-blood-and-bones.lvh.me/watch') };
