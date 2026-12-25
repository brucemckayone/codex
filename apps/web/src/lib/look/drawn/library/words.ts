/** The words of the drawn Library: its parts, by this look's names, and what each says with nothing in it. */
import type { LibKind, LibPart } from '$lib/library/parts';
import * as m from '$paraglide/messages';
import { countOf, numberWord } from '../say';

export const PART: Record<LibPart, () => string> = {
  progress: m.drawn_carry_on,
  portals: m.yl_part_portals,
  saved: m.yl_part_saved,
  bought: m.drawn_library_keep,
  finished: m.yl_part_finished,
  history: m.yl_part_history,
};

/** The same where there is less room: on the finding line and in the bar. */
export const PART_SAID: Record<LibPart, () => string> = {
  ...PART,
  portals: m.yl_short_portals,
};

interface Nothing {
  title: () => string;
  say: () => string;
  go: { href: string; label: () => string } | null;
}

/** One part by itself with nothing in it: what it is, how things get here, where to go. */
export const NOTHING: Record<LibPart, Nothing> = {
  progress: {
    title: m.drawn_library_none_carry,
    say: m.drawn_library_none_carry_say,
    go: { href: '/explore', label: m.drawn_library_go_find },
  },
  portals: {
    title: m.yl_none_portals,
    say: m.drawn_library_none_portals_say,
    go: { href: '/portals', label: m.drawn_library_go_portals },
  },
  saved: {
    title: m.yl_none_saved,
    say: m.drawn_library_none_saved_say,
    go: { href: '/explore', label: m.drawn_library_go_find },
  },
  bought: {
    title: m.yl_none_bought,
    say: m.yl_empty_bought,
    go: { href: '/explore', label: m.drawn_library_go_see },
  },
  finished: {
    title: m.yl_none_finished,
    say: m.drawn_library_none_finished_say,
    go: null,
  },
  history: {
    title: m.drawn_library_none_history,
    say: m.drawn_library_none_history_say,
    go: null,
  },
};

export const KINDS: Record<LibKind, () => string> = {
  video: m.drawn_filter_films,
  audio: m.drawn_filter_recordings,
  written: m.drawn_filter_reads,
  portal: m.drawn_filter_portals,
};

/** "Five recordings", in the kind that was chosen, or things. */
export const thingsOf = (
  kind: LibKind | null,
  count: number,
  figures = false
): string => countOf(kind ?? 'thing', count, { figures });

/** Under the tree. `newest`: the last thing they finished. */
export function treeSays(rings: number, newest: string | undefined): string {
  if (rings === 0) return m.drawn_library_tree_none();
  if (rings === 1 && newest) return m.drawn_library_tree_one({ title: newest });
  return m.drawn_library_tree({ count: numberWord(rings) });
}

/** Read out in the drawing's place. */
export function treeLabel(rings: number): string {
  if (rings === 0) return m.drawn_library_tree_label_none();
  return rings === 1
    ? m.drawn_library_tree_label_one()
    : m.drawn_library_tree_label({ count: numberWord(rings) });
}

/** The parts that could not be read, as one sentence. */
export function failedSays(failed: readonly LibPart[]): string | null {
  if (failed.length === 0) return null;
  if (failed.some((part) => part !== 'portals' && part !== 'saved'))
    return m.drawn_library_failed();
  const [a, b] = failed.map((part) => PART[part]());
  return m.yl_failed({ parts: a && b ? m.yl_and({ a, b }) : (a ?? '') });
}
