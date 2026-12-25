/**
 * What is worked out away from the page (`draw.worker.ts`), and how it is
 * asked for. One worker is hired for each, so the parts of the picture do not
 * wait for one another, and let go of when it has answered.
 */
import { logger } from '$lib/observability';
import type { body, Way } from './body';
import type { ending } from './ending';
import type { fieldOf } from './field-of';
import type { hills } from './hills';
import type { hush } from './hush';
import type { press } from './pressed';
import type { roots } from './roots';

export interface Jobs {
  field: typeof fieldOf;
  hush: typeof hush;
  press: typeof press;
  roots: typeof roots;
  hills: typeof hills;
  someone: (plan: { n: number; way: Way }) => ReturnType<typeof body>;
  ending: typeof ending;
}
export type Job = keyof Jobs;
export interface Asked<J extends Job = Job> {
  what: J;
  plan: Parameters<Jobs[J]>[0];
}

export function crew(gone: AbortSignal) {
  const hired = new Set<Worker>();
  gone.addEventListener(
    'abort',
    () => {
      for (const worker of hired) worker.terminate();
      hired.clear();
    },
    { once: true }
  );
  /** Null when it could not be done: that part of the picture is not drawn. Never answers once they have left. */
  return <J extends Job>(
    what: J,
    plan: Parameters<Jobs[J]>[0]
  ): Promise<ReturnType<Jobs[J]> | null> =>
    new Promise((done) => {
      if (gone.aborted) return;
      let worker: Worker;
      try {
        worker = new Worker(new URL('./draw.worker.ts', import.meta.url), {
          type: 'module',
        });
      } catch (error) {
        logger.warn('land.no_worker', { what, error: String(error) });
        done(null);
        return;
      }
      hired.add(worker);
      const leave = (answer: ReturnType<Jobs[J]> | null) => {
        worker.terminate();
        hired.delete(worker);
        if (!gone.aborted) done(answer);
      };
      worker.onmessage = ({ data }) => leave(data);
      worker.onerror = (event) => {
        logger.warn('land.worker_failed', { what, error: event.message });
        leave(null);
      };
      const asked: Asked<J> = { what, plan };
      worker.postMessage(asked);
    });
}
