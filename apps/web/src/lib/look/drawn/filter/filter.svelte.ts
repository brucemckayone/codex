/**
 * The filter: one for every page that has a long list (Explore, the Library,
 * Search, Portals). A page says what can be chosen as plain groups of links;
 * nothing here knows what a kind or a topic is.
 *
 * What the pieces are, and how a page puts them together:
 *
 *   const filter = createFilter('library');
 *
 *   <div class="fl-line" bind:this={line}>          the finding line
 *     <FindField … />                               a field of the page's own
 *     <FilterButton {filter} count={2} />
 *   </div>
 *   <Filters {filter} {groups} {clear} {line} show="Show 5 films" some={5 > 0}>
 *     <TakeOff {taken} {clear} />                   what is on, to press off
 *     <LongList … />                                the list
 *   </Filters>
 *
 * From 1024 the choices are a column beside the list; below that, a sheet.
 * The page's stylesheet brings theirs: it imports `filter.css`.
 *
 * Every choice is an ordinary link, and what is chosen is in the address. By
 * default each is a step in history; `replace` has each take the place of the
 * one before. However much is chosen in one visit to the sheet, it is one
 * step at most.
 */
import { MediaQuery, SvelteSet } from 'svelte/reactivity';
import { player } from '$lib/components/player/global-player.svelte';

export interface Choice {
  /** Its own in its group. */
  key: string;
  label: string;
  /** Where pressing it goes: with it on, or, when it is on, with it off. */
  href: string;
  on: boolean;
  /**
   * What it would leave, with every other choice as it is. With none left it
   * is said and cannot be pressed. Null where a number says nothing (an order).
   */
  count: number | null;
}

export interface ChoiceGroup {
  key: string;
  title: string;
  choices: readonly Choice[];
  /** One under another, for names of many lengths (topics). */
  stacked?: boolean;
  /** Only the fullest of them at first, with a way to all: past nine. */
  most?: number;
  /** Under them ("Six give no length."). */
  note?: string | null;
}

/** Something that is on, as words you press to take it off. */
export interface Taken {
  key: string;
  label: string;
  href: string;
}

/** The columns left open this visit, by page: one left open is open again. */
const stood = new SvelteSet<string>();

export type Filter = ReturnType<typeof createFilter>;

/** @param name - The page's own: its column stays open for the visit. Call it while the page is made. */
export function createFilter(name: string) {
  const wide = new MediaQuery('(min-width: 64rem)', false);
  let sheet = $state(false);
  /** What opened the column, while nothing has been made of it yet. */
  let pressed: 'hand' | 'keys' | null = null;

  // One thing stands at the right at a time: Up next, or this.
  $effect(() => {
    if (player.upNext) stood.delete(name);
  });
  // A wider window has the column instead.
  $effect(() => {
    if (wide.current) sheet = false;
  });

  return {
    name,
    /** The width of a column, and not of a sheet. */
    get wide() {
      return wide.current;
    },
    get column() {
      return wide.current && stood.has(name);
    },
    get sheet() {
      return sheet;
    },
    /** The column was opened by a press, of a hand or a key: it comes in, and into sight. Said once. */
    wasPressed(): 'hand' | 'keys' | null {
      const was = pressed;
      pressed = null;
      return was;
    },
    /** The button: the column opens or goes, or the sheet comes up. */
    press(event: MouseEvent) {
      if (!wide.current) {
        sheet = true;
        return;
      }
      if (stood.has(name)) {
        stood.delete(name);
        return;
      }
      player.upNext = false;
      // Pressed by a key, or by a screen reader, it is a click of no clicks.
      pressed = event.detail === 0 ? 'keys' : 'hand';
      stood.add(name);
    },
    /** The column goes. */
    shut() {
      stood.delete(name);
    },
    /** The sheet goes back down. */
    lower() {
      sheet = false;
    },
  };
}

/** The choices to show at first: the fullest, and any that is on, in their own order. */
export function fullest(
  choices: readonly Choice[],
  most: number
): readonly Choice[] {
  if (choices.length <= most + 1) return choices;
  const kept = new Set(
    [...choices]
      .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
      .slice(0, most)
      .map((choice) => choice.key)
  );
  return choices.filter((choice) => kept.has(choice.key) || choice.on);
}
