/** What Explore's drawing has worked out away from the page (`water.worker.ts`). */
import { crew } from '../land/crew';
import type { fieldOf } from '../land/field-of';
import type { quiet } from './quiet';
import type { Banks, BanksPlan } from './streams';

export type Jobs = {
  field: typeof fieldOf;
  quiet: typeof quiet;
  /** Its numbers as the graphics card keeps them (`../land/halves`). */
  banks: (
    plan: BanksPlan
  ) => Omit<Banks, 'out'> & { out: Uint16Array<ArrayBuffer> };
};

export const waterCrew = (gone: AbortSignal) =>
  crew<Jobs>(
    gone,
    () =>
      new Worker(new URL('./water.worker.ts', import.meta.url), {
        type: 'module',
      })
  );
