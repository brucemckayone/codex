/**
 * Reads that come in one by one, each drawn as it does, and a limit to how
 * long the page waits for all of them. Call it in a component.
 */

/** Long enough for a slow line, short enough that nobody takes the page for broken. */
const PATIENCE = 2500;

type Reads = Record<string, Promise<unknown>>;
type InOf<R extends Reads> = { [K in keyof R]?: Awaited<R[K]> };

/**
 * @param reads - None of them rejects. Null where there are none (a move):
 *   what came in before it stays.
 */
export function coming<R extends Reads>(
  reads: () => R | null | undefined,
  patience = PATIENCE
) {
  let landed = $state.raw<InOf<R>>({});
  let waited = $state(false);

  $effect(() => {
    for (const [name, read] of Object.entries(reads() ?? {})) {
      void read.then((value) => {
        landed = { ...landed, [name]: value };
      });
    }
  });
  $effect(() => {
    const timer = setTimeout(() => {
      waited = true;
    }, patience);
    return () => clearTimeout(timer);
  });

  return {
    get in() {
      return landed;
    },
    /** They have had their time: whatever is in is shown without the rest. */
    get waited() {
      return waited;
    },
  };
}
