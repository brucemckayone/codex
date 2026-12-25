/** What the front page has worked out away from it (`draw.worker.ts`). */
import type { Someone, Way } from './body';
import { crew } from './crew';
import type { EndPlan } from './ending';
import type { Field, fieldOf } from './field-of';
import type { HillMap, HillPlan } from './hills';
import type { press } from './pressed';
import type { RootMap, RootPlan } from './roots';

/** The same answer with its numbers as the graphics card keeps them (`./halves`). */
type Halved<A> = Omit<A, 'out'> & { out: Uint16Array<ArrayBuffer> };
type MapJob<P, A> = (plan: P) => Halved<A>;

export type Jobs = {
  /** The mark: read here too, for where its line ends, so its numbers stay whole. */
  field: typeof fieldOf;
  /** A word, as the shader reads it. */
  word: MapJob<Parameters<typeof fieldOf>[0], Field>;
  press: typeof press;
  roots: MapJob<RootPlan, RootMap>;
  hills: MapJob<HillPlan, HillMap>;
  someone: MapJob<{ n: number; way: Way }, Someone>;
  ending: MapJob<EndPlan, RootMap>;
};

export const landCrew = (gone: AbortSignal) =>
  crew<Jobs>(
    gone,
    () =>
      new Worker(new URL('./draw.worker.ts', import.meta.url), {
        type: 'module',
      })
  );
