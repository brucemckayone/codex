/** What the front page has worked out away from it (`draw.worker.ts`). */
import type { body, Way } from './body';
import { crew } from './crew';
import type { ending } from './ending';
import type { fieldOf } from './field-of';
import type { hills } from './hills';
import type { press } from './pressed';
import type { roots } from './roots';

export type Jobs = {
  field: typeof fieldOf;
  press: typeof press;
  roots: typeof roots;
  hills: typeof hills;
  someone: (plan: { n: number; way: Way }) => ReturnType<typeof body>;
  ending: typeof ending;
};

export const landCrew = (gone: AbortSignal) =>
  crew<Jobs>(
    gone,
    () =>
      new Worker(new URL('./draw.worker.ts', import.meta.url), {
        type: 'module',
      })
  );
