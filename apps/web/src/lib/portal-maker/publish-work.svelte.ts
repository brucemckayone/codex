/**
 * What is done to a portal as a whole: published, taken off sale and put back
 * on, shown on the landing page, its changes thrown away, deleted.
 *
 * ONE AT A TIME, and each ends in one of five ways:
 * - done;
 * - refused, and then nothing was done, always;
 * - what visitors have was changed meanwhile, in today's builder or in another
 *   window: nothing was published, and what will change is told anew first;
 * - somebody else was first, which the draft says (`desk.stale`);
 * - no answer. Then nobody knows whether it was done, so that is what is said,
 *   and it is offered again. That is safe: it is the same revision, and the
 *   server knows it by that.
 */
import type {
  OpenPortal,
  PortalChangedElsewhere,
  PortalDoc,
  PortalInUse,
  PortalNeed,
  PortalSale,
  PortalState,
  PublishedPortal,
} from '@codex/shared-types';
import type { Alone, Desk } from './desk.svelte';
import { insideOf } from './people-words';

/** Nothing was done. */
export type Refused =
  | { ok: false; needs: PortalNeed[] }
  | { ok: false; message?: string };
type Late = { ok: false; stale: PortalChangedElsewhere };

/** What visitors have is another than was thought: this. */
type Reopened = { ok: false; reopened: OpenPortal };

export interface PublishServer {
  /** The draft of that number, over the portal so marked (`OpenPortal.liveRev`). */
  publish(
    rev: number,
    liveRev: string
  ): Promise<{ ok: true; portal: PublishedPortal } | Refused | Late | Reopened>;
  /** Back to what visitors have. */
  discard(
    rev: number
  ): Promise<{ ok: true; portal: OpenPortal } | Refused | Late>;
  sell(on: boolean): Promise<({ ok: true } & PortalSale) | Refused>;
  show(on: boolean): Promise<{ ok: true; onFront: boolean } | Refused>;
  remove(): Promise<
    { ok: true } | { ok: false; message?: string; inUse?: PortalInUse }
  >;
}

export type Act = 'publish' | 'off' | 'on' | 'discard' | 'front' | 'delete';

export type Trouble = { act: Act } & (
  | /** What was typed last could not be sent, so it was not begun. */
  { why: 'unsent' }
  /** Nobody knows whether it was done. */
  | { why: 'unknown' }
  | { why: 'needs'; needs: PortalNeed[] }
  /** What visitors have was changed meanwhile, or whether it is on sale. */
  | { why: 'moved' | 'taken-off' | 'put-back' }
  /** Somebody is at the checkout with it. */
  | { why: 'checkout' }
  | { why: 'refused'; message: string }
);

export interface Published {
  /** Nobody could see it before. */
  first: boolean;
  /** It was off sale, and is on sale with this. */
  back: boolean;
  changes: number;
  notice: PublishedPortal['notice'];
}

export interface PublishOptions {
  desk: Desk<PortalDoc>;
  server: PublishServer;
  state: () => PortalState;
  liveRev: () => string;
  /** How many changes wait. */
  changes: () => number;
  /** Before a publish: into the draft, what only this screen knows. */
  writeDown?(): void;
  /** The portal as it is now, as far as an answer tells. */
  learn(portal: Partial<OpenPortal>): void;
}
export type PublishWork = ReturnType<typeof createPublish>;

export function createPublish(options: PublishOptions) {
  const { desk, server, learn } = options;
  let busy = $state<Act | null>(null);
  let trouble = $state.raw<Trouble | null>(null);
  /** The draft as it was when it was refused (`desk.made`). */
  let refusedAt = $state(0);
  let published = $state.raw<Published | null>(null);

  async function doing(act: Act, work: () => Promise<boolean>) {
    if (busy) return false;
    busy = act;
    trouble = null;
    published = null;
    try {
      return await work();
    } catch {
      trouble = { act, why: 'unknown' };
      return false;
    } finally {
      busy = null;
    }
  }
  function because(why: Trouble): false {
    refusedAt = desk.made;
    trouble = why;
    return false;
  }
  const refuse = (act: Act, answer: Refused): false =>
    because(
      'needs' in answer
        ? { act, why: 'needs', needs: answer.needs }
        : { act, why: 'refused', message: answer.message ?? '' }
    );

  /** With the draft held still. `done` is told what the server answered. */
  async function onDraft<P extends OpenPortal>(
    act: Act,
    ask: (
      rev: number
    ) => Promise<{ ok: true; portal: P } | Refused | Late | Reopened>,
    done: (portal: P) => void
  ): Promise<boolean> {
    let was = false;
    const begun = await desk.alone(async (rev): Promise<Alone> => {
      const answer = await ask(rev);
      if (answer.ok === false) {
        if ('stale' in answer) return { stale: answer.stale };
        if ('reopened' in answer) {
          const { state } = answer.reopened;
          const sold = state !== options.state();
          learn(answer.reopened);
          because({
            act,
            why: !sold ? 'moved' : state === 'off' ? 'taken-off' : 'put-back',
          });
        } else refuse(act, answer);
        return null;
      }
      was = true;
      done(answer.portal);
      return { rev: answer.portal.rev };
    });
    // Somebody else's version is said where the draft says it.
    if (!begun && !desk.stale) trouble = { act, why: 'unsent' };
    return was;
  }

  return {
    get busy() {
      return busy;
    },
    /**
     * A refusal is of the draft it was given for: what it asked for may have
     * been put right since, on another step. That nobody knows stays, until
     * somebody does.
     */
    get trouble() {
      if (trouble?.why === 'unknown') return trouble;
      if (trouble?.why === 'unsent') return desk.unsent ? trouble : null;
      return desk.made === refusedAt ? trouble : null;
    },
    /** What was just published, until something else is done. */
    get published() {
      return published;
    },
    /** What it was refused for was put right, and not in the draft. */
    mended(): void {
      if (trouble?.why === 'needs') trouble = null;
    },

    publish: () =>
      doing('publish', () => {
        const [state, changes] = [options.state(), options.changes()];
        options.writeDown?.();
        const ask = (rev: number) => server.publish(rev, options.liveRev());
        return onDraft('publish', ask, (portal) => {
          learn(portal);
          published = {
            first: state === 'draft',
            back: state === 'off',
            changes,
            notice: portal.notice,
          };
        });
      }),

    /** What was written since the last publish. It is given back, for an undo. */
    async discard(): Promise<PortalDoc | null> {
      let mine: PortalDoc | null = null;
      await doing('discard', () =>
        onDraft('discard', server.discard, (portal) => {
          mine = $state.snapshot(desk.doc) as PortalDoc;
          learn(portal);
          if (portal.live)
            desk.takeTheirs({ rev: portal.rev, doc: portal.live });
        })
      );
      return mine;
    },

    sell: (on: boolean) =>
      doing(on ? 'on' : 'off', async () => {
        const answer = await server.sell(on);
        if (answer.ok === false) return refuse(on ? 'on' : 'off', answer);
        // The next publish is over the portal as it is with this.
        const { state, pageUp, liveRev } = answer;
        learn({ state, pageUp, liveRev });
        return true;
      }),

    show: (on: boolean) =>
      doing('front', async () => {
        const answer = await server.show(on);
        if (answer.ok === false) return refuse('front', answer);
        learn({ onFront: answer.onFront });
        return true;
      }),

    remove: () =>
      doing('delete', async () => {
        const answer = await server.remove();
        if (answer.ok !== false) return true;
        const { inUse } = answer;
        if (!inUse) return refuse('delete', answer);
        // Then the page itself says who has it.
        const { inside, payers, checkout } = inUse;
        learn({ inside, payers });
        return checkout && !insideOf(inside)
          ? because({ act: 'delete', why: 'checkout' })
          : refuse('delete', answer);
      }),
  };
}
