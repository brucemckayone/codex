/**
 * The page's one rule for everything a person opens on it (Codex-4mxee.10.2;
 * prototype H round P4's answers, bug a: `portalstory.js` wireMore with
 * `portalpage.js` holdPlace and keepPlace). Every Read more, and every
 * question or stage's practices (a `<details>`), tells the page just before
 * it opens or closes, and just after, so nothing above it or beside it moves.
 */
import { getContext, setContext } from 'svelte';

export interface MoreHooks {
  /** Just before: hold the chapter as it stands. What it returns, `after` is given. */
  before(control: HTMLElement, opening: boolean): unknown;
  /** Just after, once the page has drawn it. */
  after(control: HTMLElement, opening: boolean, kept: unknown): void;
}

const KEY = Symbol('portal-page-more');

export function setMore(hooks: MoreHooks): void {
  setContext(KEY, hooks);
}

export function getMore(): MoreHooks {
  return (
    getContext<MoreHooks | undefined>(KEY) ?? {
      before: () => null,
      after: () => {},
    }
  );
}
