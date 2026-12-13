/**
 * Moving into a topic, and between topics (Org Home epic 6, Codex-4mxee.6.3;
 * prototype H, kit/tmove.js, round TM1, the owner's "Yes, as built",
 * 2026-11-30): whatever you press to open a topic grows into the top of the
 * topic's page, and back is the same move reversed.
 *
 *   in      a way in (a tile, a shelf's heading, a picture) → the topic's top
 *   across  one topic's page to another's: the way in on it, or its top,
 *           → the new top
 *   out     the topic's top → the way back into it on the page you return
 *           to, when it is on the screen; else the page simply fades
 *
 * It rides on the app's one view-transition helper (`view-transition.ts`),
 * which never starts a transition under Reduce Motion or without view
 * transitions, so then there is no move at all.
 *
 * WHAT IT NAMES, AND WHEN. A move names its two parts (`topic-card` for the
 * part, `topic-pic` for its picture) only for the one navigation that uses
 * them, and unnames them as it ends: a name left on the page would make the
 * next, unrelated navigation carry it.
 *
 * WHAT A PAGE MARKS. Any element that names a topic can be a way in: it
 * carries `data-topic-way="<slug>"` and links to `/topics/<slug>`; its
 * picture, if it has one, carries `data-topic-pic`. A topic's top carries
 * `data-topic-top="<slug>"`, its picture `data-topic-pic`. That is all a new
 * way in (search's pictures, epic 7) has to add.
 */

export type MoveDir = 'in' | 'across' | 'out';

export interface TopicMove {
  dir: MoveDir;
  /** The topic being left (across, out), or null. */
  from: string | null;
  /** The topic being opened (in, across), or null. */
  to: string | null;
}

const TOPIC_PATH = /^\/topics\/([^/]+)\/?$/;

/** The topic a path is the page of, or null. */
export function topicOfPath(
  pathname: string | null | undefined
): string | null {
  const match = pathname ? TOPIC_PATH.exec(pathname) : null;
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

/** The move a navigation makes, from its two paths, or null for none. */
export function topicMoveOf(
  fromPath: string | null | undefined,
  toPath: string | null | undefined
): TopicMove | null {
  const from = topicOfPath(fromPath);
  const to = topicOfPath(toPath);
  if (to && !from) return { dir: 'in', from: null, to };
  if (to && from) return to === from ? null : { dir: 'across', from, to };
  if (from && toPath != null) return { dir: 'out', from, to: null };
  return null;
}

/** The view-transition names a move gives its two parts. */
export const MOVE_NAMES = { part: 'topic-card', picture: 'topic-pic' } as const;

/** The page a move reads and names: the document, or a test's stand-in. */
export interface MoveScene {
  /** A way into the topic on the screen, or null. */
  wayIn(slug: string): Element | null;
  /** The topic's top on the screen, or null. */
  top(slug: string): Element | null;
  /** The picture a part carries, or null. */
  pictureOf(part: Element): Element | null;
  name(el: Element, name: string): void;
  unname(el: Element): void;
  /** `html[data-topic-move]`, while a move runs (its CSS is scoped to it). */
  mark(dir: 'in' | 'out' | null): void;
}

export interface StagedMove {
  /** Inside the transition's update, once the new page is drawn. */
  land(): void;
  /** When the transition is over (or did not run): no name stays. */
  end(): void;
}

/** Name the old part now; `land` names the new one once the page has changed. */
export function stageMove(move: TopicMove, scene: MoveScene): StagedMove {
  const top = (slug: string | null) => (slug ? scene.top(slug) : null);
  const wayIn = (slug: string | null) => (slug ? scene.wayIn(slug) : null);
  const source: Element | null =
    move.dir === 'out'
      ? top(move.from)
      : (wayIn(move.to) ?? (move.dir === 'across' ? top(move.from) : null));
  const sourcePic = source ? scene.pictureOf(source) : null;
  const named: Element[] = [];
  const name = (el: Element | null, as: string) => {
    if (!el) return;
    scene.name(el, as);
    named.push(el);
  };
  name(source, MOVE_NAMES.part);
  name(sourcePic, MOVE_NAMES.picture);
  scene.mark(move.dir === 'out' ? 'out' : 'in');

  const clear = () => {
    for (const el of named.splice(0)) scene.unname(el);
  };

  return {
    land() {
      clear();
      // Nothing was named on the old page: the new one has nothing to grow from.
      if (!source) return;
      const target = move.dir === 'out' ? wayIn(move.from) : top(move.to);
      if (!target) return;
      name(target, MOVE_NAMES.part);
      if (sourcePic) name(scene.pictureOf(target), MOVE_NAMES.picture);
    },
    end() {
      clear();
      scene.mark(null);
    },
  };
}

/** Whether an element is drawn and at least partly on the screen. */
function onScreen(el: Element): boolean {
  const box = el.getBoundingClientRect();
  return (
    box.width > 1 &&
    box.height > 1 &&
    box.bottom > 0 &&
    box.right > 0 &&
    box.top < window.innerHeight &&
    box.left < window.innerWidth &&
    !el.closest('[inert], [hidden]')
  );
}

const first = (doc: Document, selector: string) =>
  [...doc.querySelectorAll(selector)].find(onScreen) ?? null;

/** The real page: what is on the screen now. */
export function documentScene(doc: Document): MoveScene {
  return {
    wayIn: (slug) => first(doc, `[data-topic-way="${CSS.escape(slug)}"]`),
    top: (slug) => first(doc, `[data-topic-top="${CSS.escape(slug)}"]`),
    pictureOf: (part) => part.querySelector('[data-topic-pic]'),
    name: (el, as) => {
      if (el instanceof HTMLElement || el instanceof SVGElement)
        el.style.viewTransitionName = as;
    },
    unname: (el) => {
      if (el instanceof HTMLElement || el instanceof SVGElement)
        el.style.viewTransitionName = '';
    },
    mark: (dir) => {
      if (dir) doc.documentElement.dataset.topicMove = dir;
      else delete doc.documentElement.dataset.topicMove;
    },
  };
}
