/** How far one press goes, everywhere in the player. */
export const SKIP = 15;

const STEPS: Record<string, number> = {
  ArrowLeft: -SKIP,
  ArrowDown: -SKIP,
  ArrowRight: SKIP,
  ArrowUp: SKIP,
  PageDown: -60,
  PageUp: 60,
};

/** How far a key on the line goes, in seconds; null for one that is not the line's. */
export const stepOf = (key: string): number | null => STEPS[key] ?? null;
