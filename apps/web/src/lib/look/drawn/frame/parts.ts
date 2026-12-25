/**
 * What the bar at the foot holds, as one row of parts. A page says what goes
 * in it through the app's own store (`claimBarTools`), drawn or not, and the
 * kinds stand there wherever Explore's pages do; this puts them in one order
 * with a rule between what is different in kind. No DOM: the bar draws it.
 */

import {
  barShowsKinds,
  currentKind,
  FRAME_KINDS,
  type FrameKind,
  kindHref,
} from '$lib/components/layout/ActionBar/action-bar';
import type {
  BarAction,
  BarJump,
  BarTools,
} from '$lib/components/layout/ActionBar/bar-tools.svelte';
import * as m from '$paraglide/messages';
import type { IconName } from '../draw/icons';

interface Common {
  key: string;
  label: string;
  /** A small number after the label. */
  count?: number;
  current: boolean;
  /** It stands apart from what is before it. */
  apart: boolean;
}

export type Part = Common &
  (
    | {
        does: 'go';
        href: string;
        replace: boolean;
        /** What it is when there is no room for its word (a phone's kinds). */
        sign?: IconName;
        /** One press starts it. */
        play?: boolean;
        /** Nothing there under the filters: said, but no way anywhere. */
        off?: boolean;
      }
    | { does: 'jump'; target: string }
    | { does: 'press'; action: BarAction }
  );

const KIND: Record<FrameKind, { label: () => string; sign: IconName }> = {
  video: { label: m.frame_kind_watch, sign: 'film' },
  audio: { label: m.frame_kind_listen, sign: 'listen' },
  written: { label: m.frame_kind_read, sign: 'read' },
};

/**
 * What is chosen on one of them and means the same on the others, by its name
 * in the address (`../explore/choose`, whose test holds the two together). Not
 * "every topic": that is a page of Explore's, and no choice.
 */
const GOES_ALONG = ['topic', 'who', 'len', 'by', 'pick', 'ord'] as const;

/**
 * Everything, then Watch, Listen and Read, on Explore and the kinds' own
 * pages. What is chosen goes along from one to the next.
 */
export function kindParts(url: URL): Part[] {
  if (!barShowsKinds(url.pathname)) return [];
  const at = currentKind(url.pathname, url.searchParams);
  const chosen = new URLSearchParams();
  for (const name of GOES_ALONG) {
    const value = url.searchParams.get(name);
    if (value) chosen.set(name, value);
  }
  const along = (path: string) =>
    chosen.size > 0 ? `${path}?${chosen}` : path;
  const kind = (
    key: string,
    href: string,
    label: string,
    sign: IconName,
    current: boolean
  ): Part => ({
    does: 'go',
    key,
    href,
    label,
    sign,
    current,
    replace: false,
    apart: false,
  });
  return [
    kind(
      'all',
      along('/explore'),
      m.org_explore_filter_all(),
      'all',
      at === null
    ),
    ...FRAME_KINDS.map((k) =>
      kind(k, along(kindHref(k)), KIND[k].label(), KIND[k].sign, at === k)
    ),
  ];
}

/** The page's own parts. `marked`: which jump is the one they are at. */
export function pageParts(
  tools: BarTools,
  marked: (jump: BarJump) => boolean
): Part[] {
  const parts: Part[] = tools.jumps.map((jump) => {
    const common = {
      key: `jump-${jump.target}`,
      label: jump.label,
      count: jump.count,
      current: marked(jump),
      apart: false,
    };
    return jump.href
      ? {
          ...common,
          does: 'go',
          href: jump.href,
          replace: jump.replace === true,
          off: jump.disabled === true && !common.current,
        }
      : { ...common, does: 'jump', target: jump.target };
  });
  const apart = () => parts.length > 0;
  const acts = tools.actions ?? [];
  acts.forEach((action, i) => {
    parts.push({
      does: 'press',
      key: `act-${action.id}`,
      label: action.label,
      count: action.count || undefined,
      current: false,
      apart: i === 0 && apart(),
      action,
    });
  });
  for (const [key, to, play] of [
    ['go', tools.go, true],
    ['more', tools.more, false],
  ] as const) {
    if (!to) continue;
    parts.push({
      does: 'go',
      key,
      href: to.href,
      label: to.label,
      replace: false,
      play,
      current: false,
      apart: apart(),
    });
  }
  return parts;
}

/** The kinds first, then the page's, with a rule between the two. */
export function partsOf(kinds: Part[], page: Part[]): Part[] {
  if (kinds.length === 0) return page;
  return [
    ...kinds,
    ...page.map((part, i) => (i === 0 ? { ...part, apart: true } : part)),
  ];
}

/**
 * Whether there is anything to choose: one part alone says where they are and
 * nothing more, unless it is something to press.
 */
export function hasChoice(parts: readonly Part[]): boolean {
  return (
    parts.length > 1 ||
    parts.some(
      (part) => part.does === 'press' || (part.does === 'go' && part.play)
    )
  );
}
