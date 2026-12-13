/**
 * What the desktop's action bar holds where you are (Codex-4mxee.4.3), as a
 * pure function of the address.
 *
 * Watch, Listen and Read are the tools of the places that browse: For you and
 * Browse. Until epic 6 gives each kind a view of its own, a kind is Browse
 * filtered to it (`/explore?type=…`, the type values Explore's load accepts).
 * Pressing the current one again goes back to everything.
 */

/** Watch, Listen, Read: Explore's `type` values, in the bar's order. */
export const FRAME_KINDS = ['video', 'audio', 'written'] as const;
export type FrameKind = (typeof FRAME_KINDS)[number];

const BROWSE = '/explore';

/** For you (the org's home) and Browse carry the kinds; other places do not. */
export function barShowsKinds(pathname: string): boolean {
  return pathname === '/' || pathname === BROWSE;
}

function isKind(value: string | null): value is FrameKind {
  return (FRAME_KINDS as readonly string[]).includes(value ?? '');
}

/** The kind Browse is filtered to, if any. */
export function currentKind(
  pathname: string,
  searchParams: URLSearchParams
): FrameKind | null {
  if (pathname !== BROWSE) return null;
  const type = searchParams.get('type');
  return isKind(type) ? type : null;
}

/** Browse filtered to `kind`; the current kind's leads back to everything. */
export function kindHref(kind: FrameKind, current: FrameKind | null): string {
  return kind === current ? BROWSE : `${BROWSE}?type=${kind}`;
}
