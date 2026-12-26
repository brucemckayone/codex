/** What Explore's drawing has worked out away from the page (`water.worker.ts`). */
import { crew } from '../land/crew';
import type { Field } from '../land/field-of';
import type { Tail } from '../land/tail';
import type { quiet } from './quiet';
import type { Banks, BanksPlan, Flow, StreamsPlan } from './streams';

export interface RunPlan extends Pick<BanksPlan, 'W' | 'H' | 'cell'> {
  plan: StreamsPlan;
  /** How the water is shared out to begin with, and in how many lines. */
  share: number[];
  count: number;
}

export type Jobs = {
  /** The mark, and where its own line ends. */
  field: (plan: { mask: Uint8Array; n: number }) => Field & { tail: Tail };
  quiet: typeof quiet;
  /** Where the water runs, its edges as it is shared out, and how far the page is from it: as the graphics card keeps that (`../land/halves`). */
  run: (plan: RunPlan) => {
    flow: Flow;
    out: Float32Array<ArrayBuffer>;
    bank: Omit<Banks, 'out'> & { out: Uint16Array<ArrayBuffer> };
  };
};

export const waterCrew = (gone: AbortSignal) =>
  crew<Jobs>(
    gone,
    () =>
      new Worker(new URL('./water.worker.ts', import.meta.url), {
        type: 'module',
      })
  );
