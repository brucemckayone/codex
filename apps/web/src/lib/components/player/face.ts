/**
 * What a player that draws nothing itself (`bare`) tells the room round it.
 * The VideoPlayer and the AudioPlayer keep all of the hard part: signing,
 * renewing, the place, a retry. A look that draws its own controls needs only
 * this and the element (`global-player.svelte.ts`).
 *
 * Its getters are live: read in a component, they follow the player.
 */
export interface Picture {
  /** "720p". */
  label: string;
  level: number;
}

/** The player chooses the picture by the speed of the line. */
export const AUTO_PICTURE = -1;

export interface Face {
  /** Not there yet, or it stopped for more. */
  readonly waiting: boolean;
  /** Why it will not play, in words for whoever is watching. */
  readonly failed: string | null;
  /** A new link, and the same place. */
  retry(): void;
  /** The pictures it can be asked for; none where the browser chooses. */
  readonly pictures: readonly Picture[];
  readonly picture: number;
  setPicture(level: number): void;
}

/** Given as the player mounts, and null as it goes. */
export type OnFace = (face: Face | null) => void;
