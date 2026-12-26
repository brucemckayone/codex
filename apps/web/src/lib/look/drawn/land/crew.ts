/**
 * What a drawing has worked out away from the page. One worker is hired for
 * each job, so the parts of a picture do not wait for one another, and let go
 * of when it has answered.
 */
import { logger } from '$lib/observability';
import type { HushMap, HushPlan } from './hush';

/** Each job by its name: what it is given, and what it answers. */
export type JobTable<T> = {
  [J in keyof T]: (plan: never) => { out: { buffer: ArrayBufferLike } };
};
export interface Asked<T extends JobTable<T>, J extends keyof T = keyof T> {
  what: J;
  plan: Parameters<T[J]>[0];
}

/**
 * `hire` makes the worker where it is asked for, for Vite only finds one
 * written out in full:
 * `() => new Worker(new URL('./my.worker.ts', import.meta.url), { type: 'module' })`.
 */
export function crew<T extends JobTable<T>>(
  gone: AbortSignal,
  hire: () => Worker
) {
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
  return <J extends keyof T>(
    what: J,
    plan: Parameters<T[J]>[0]
  ): Promise<ReturnType<T[J]> | null> =>
    new Promise((done) => {
      if (gone.aborted) return;
      let worker: Worker;
      try {
        worker = hire();
      } catch (error) {
        logger.warn('scene.no_worker', {
          what: String(what),
          error: String(error),
        });
        done(null);
        return;
      }
      hired.add(worker);
      const leave = (answer: ReturnType<T[J]> | null) => {
        worker.terminate();
        hired.delete(worker);
        if (!gone.aborted) done(answer);
      };
      worker.onmessage = ({ data }) => leave(data);
      worker.onerror = (event) => {
        logger.warn('scene.worker_failed', {
          what: String(what),
          error: event.message,
        });
        leave(null);
      };
      const asked: Asked<T, J> = { what, plan };
      worker.postMessage(asked);
    });
}

/** Where a drawing goes quiet: behind the words it is told of (`./lines`). */
export function hushed(
  gone: AbortSignal,
  plan: HushPlan
): Promise<HushMap | null> {
  const work = crew<{ hush: (plan: HushPlan) => HushMap }>(
    gone,
    () =>
      new Worker(new URL('./hush.worker.ts', import.meta.url), {
        type: 'module',
      })
  );
  return work('hush', plan);
}
