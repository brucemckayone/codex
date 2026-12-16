/**
 * What the desktop's action bar holds where you are (Codex-4mxee.4.3), as a
 * pure function of the address.
 *
 * Watch, Listen and Read are the tools of the places that browse: Browse and
 * the kinds' own views (epic 6, Codex-4mxee.6.1: `/watch`, `/listen`,
 * `/read`). For you holds its own halves instead, For me and From the org
 * (prototype H, kit/side.js `toolsHtml`; `bar-tools.svelte.ts`). The bar is
 * only ever drawn for someone inside, so a kind leads to its own view; a
 * visitor who reaches one is sent to Explore filtered to it
 * (`$lib/server/kind-view`).
 */
import { KIND_ROUTES, type KindRoute } from '$lib/kinds/view';
import * as m from '$paraglide/messages';

/** Watch, Listen, Read: Explore's `type` values, in the bar's order. */
export const FRAME_KINDS = ['video', 'audio', 'written'] as const;
export type FrameKind = (typeof FRAME_KINDS)[number];

const BROWSE = '/explore';

/** Each kind's own view. */
const KIND_PATH: Record<FrameKind, `/${KindRoute}`> = {
  video: '/watch',
  audio: '/listen',
  written: '/read',
};

/** The kind a kind view's path shows, if it is one. */
function kindOfPath(pathname: string): FrameKind | null {
  const route = pathname.slice(1);
  return Object.hasOwn(KIND_ROUTES, route)
    ? KIND_ROUTES[route as KindRoute]
    : null;
}

/** Browse and the kind views carry the kinds; other places do not. */
export function barShowsKinds(pathname: string): boolean {
  return pathname === BROWSE || kindOfPath(pathname) !== null;
}

function isKind(value: string | null): value is FrameKind {
  return (FRAME_KINDS as readonly string[]).includes(value ?? '');
}

/** The kind you are in: a kind view's, or the one Explore is filtered to. */
export function currentKind(
  pathname: string,
  searchParams: URLSearchParams
): FrameKind | null {
  const own = kindOfPath(pathname);
  if (own) return own;
  if (pathname !== BROWSE) return null;
  const type = searchParams.get('type');
  return isKind(type) ? type : null;
}

/** The kind's own view. */
export function kindHref(kind: FrameKind): string {
  return KIND_PATH[kind];
}

/**
 * The bar's search named for its place (Codex-4mxee.10.6; prototype H,
 * kit/side.js `SCOPE`): a kind's view searches its own kind.
 */
export const KIND_SEARCH: Record<FrameKind, () => string> = {
  video: m.frame_search_videos,
  audio: m.frame_search_recordings,
  written: m.frame_search_articles,
};

/**
 * Whether a page's tools hold anything for the bar's group to show (H hides
 * the group when they do not, kit/side.js `toolsHtml`): a page that only
 * names its search draws no empty group.
 */
export function barToolsHold(tools: {
  jumps: readonly unknown[];
  actions?: readonly unknown[];
  go?: unknown;
  more?: unknown;
}): boolean {
  return (
    tools.jumps.length > 0 ||
    (tools.actions?.length ?? 0) > 0 ||
    !!tools.go ||
    !!tools.more
  );
}
