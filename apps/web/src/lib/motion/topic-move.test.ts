// @vitest-environment node
/**
 * Moving into and between topics (Codex-4mxee.6.3): the helper picks the
 * move from the navigation (into, across, out), names its two parts for
 * that navigation only, and there is no move under Reduce Motion or without
 * view transitions.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  MOVE_NAMES,
  type MoveScene,
  stageMove,
  topicMoveOf,
  topicOfPath,
} from './topic-move';
import { pageTransition, type TransitionEnv } from './view-transition';

describe('the move a navigation makes', () => {
  it('is into a topic from anywhere else', () => {
    expect(topicMoveOf('/', '/topics/ritual')).toEqual({
      dir: 'in',
      from: null,
      to: 'ritual',
    });
    expect(topicMoveOf('/watch', '/topics/sound-vibration')).toEqual({
      dir: 'in',
      from: null,
      to: 'sound-vibration',
    });
  });

  it('is across between two topics', () => {
    expect(topicMoveOf('/topics/ritual', '/topics/breath')).toEqual({
      dir: 'across',
      from: 'ritual',
      to: 'breath',
    });
  });

  it('is out of a topic to anywhere else', () => {
    expect(topicMoveOf('/topics/ritual', '/')).toEqual({
      dir: 'out',
      from: 'ritual',
      to: null,
    });
    expect(topicMoveOf('/topics/ritual', '/watch')).toEqual({
      dir: 'out',
      from: 'ritual',
      to: null,
    });
  });

  it('is none between two places neither of which is a topic, or within one topic', () => {
    expect(topicMoveOf('/', '/watch')).toBeNull();
    expect(topicMoveOf('/topics/ritual', '/topics/ritual')).toBeNull();
    expect(topicMoveOf('/topics', '/explore')).toBeNull();
    expect(topicMoveOf(null, '/')).toBeNull();
  });

  it('reads a topic’s path, its slug decoded, and nothing deeper', () => {
    expect(topicOfPath('/topics/ritual')).toBe('ritual');
    expect(topicOfPath('/topics/caf%C3%A9')).toBe('café');
    expect(topicOfPath('/topics/ritual/more')).toBeNull();
    expect(topicOfPath('/topics/%E0%A4')).toBeNull();
  });
});

/** A page of named stand-ins: `before` is drawn until `swap()`, then `after`. */
function fakeScene(
  before: Record<string, string>,
  after: Record<string, string>
) {
  let drawn = before;
  const names = new Map<string, string>();
  let mark: string | null = null;
  const el = (id: string) => ({ id }) as unknown as Element;
  const idOf = (e: Element) => (e as unknown as { id: string }).id;
  const scene: MoveScene = {
    wayIn: (slug) => (drawn[`way:${slug}`] ? el(drawn[`way:${slug}`]) : null),
    top: (slug) => (drawn[`top:${slug}`] ? el(drawn[`top:${slug}`]) : null),
    pictureOf: (part) =>
      drawn[`pic:${idOf(part)}`] ? el(drawn[`pic:${idOf(part)}`]) : null,
    name: (e, as) => {
      names.set(idOf(e), as);
    },
    unname: (e) => {
      names.delete(idOf(e));
    },
    mark: (dir) => {
      mark = dir;
    },
  };
  return {
    scene,
    names,
    mark: () => mark,
    swap: () => {
      drawn = after;
    },
  };
}

describe('what a move names', () => {
  it('into: the way in and its picture first, then the topic’s top and its picture, then nothing', () => {
    const page = fakeScene(
      { 'way:ritual': 'tile', 'pic:tile': 'tile-pic' },
      { 'top:ritual': 'top', 'pic:top': 'top-pic' }
    );
    const staged = stageMove(
      { dir: 'in', from: null, to: 'ritual' },
      page.scene
    );
    expect(Object.fromEntries(page.names)).toEqual({
      tile: MOVE_NAMES.part,
      'tile-pic': MOVE_NAMES.picture,
    });
    expect(page.mark()).toBe('in');

    page.swap();
    staged.land();
    expect(Object.fromEntries(page.names)).toEqual({
      top: MOVE_NAMES.part,
      'top-pic': MOVE_NAMES.picture,
    });

    staged.end();
    expect(page.names.size).toBe(0);
    expect(page.mark()).toBeNull();
  });

  it('across: a way in on the old topic’s page, else its top, grows into the new top', () => {
    const page = fakeScene(
      { 'top:ritual': 'old-top' },
      { 'top:breath': 'new-top' }
    );
    const staged = stageMove(
      { dir: 'across', from: 'ritual', to: 'breath' },
      page.scene
    );
    expect(Object.fromEntries(page.names)).toEqual({
      'old-top': MOVE_NAMES.part,
    });
    page.swap();
    staged.land();
    expect(Object.fromEntries(page.names)).toEqual({
      'new-top': MOVE_NAMES.part,
    });
  });

  it('out: the top goes back into its way in, when that is on the screen; else the page just fades', () => {
    const back = fakeScene({ 'top:ritual': 'top' }, { 'way:ritual': 'tile' });
    const staged = stageMove(
      { dir: 'out', from: 'ritual', to: null },
      back.scene
    );
    expect(back.mark()).toBe('out');
    back.swap();
    staged.land();
    expect(Object.fromEntries(back.names)).toEqual({ tile: MOVE_NAMES.part });

    const away = fakeScene({ 'top:ritual': 'top' }, {});
    const gone = stageMove(
      { dir: 'out', from: 'ritual', to: null },
      away.scene
    );
    away.swap();
    gone.land();
    expect(away.names.size).toBe(0);
  });

  it('with no way in on the screen, names nothing on either page', () => {
    const page = fakeScene({}, { 'top:ritual': 'top' });
    const staged = stageMove(
      { dir: 'in', from: null, to: 'ritual' },
      page.scene
    );
    expect(page.names.size).toBe(0);
    page.swap();
    staged.land();
    expect(page.names.size).toBe(0);
  });
});

describe('the move on the page’s navigation', () => {
  function nav(from: string, to: string) {
    return {
      from: { url: new URL(`https://org.test${from}`) } as never,
      to: { url: new URL(`https://org.test${to}`) } as never,
      complete: Promise.resolve(),
    };
  }
  function start() {
    return vi.fn((update: () => Promise<void>) => {
      const finished = update();
      return { ready: Promise.resolve(), finished, skipTransition: vi.fn() };
    });
  }

  it('names the parts for the one navigation, and none stays once it has run', async () => {
    const page = fakeScene({ 'way:ritual': 'tile' }, { 'top:ritual': 'top' });
    const begin = start();
    const env: TransitionEnv = {
      start: begin,
      reducedMotion: false,
      scene: page.scene,
    };
    const waiting = pageTransition(nav('/', '/topics/ritual'), env);
    expect(Object.fromEntries(page.names)).toEqual({ tile: MOVE_NAMES.part });
    page.swap();
    await waiting;
    await begin.mock.results[0]?.value.finished;
    await Promise.resolve();
    await Promise.resolve();
    expect(page.names.size).toBe(0);
    expect(page.mark()).toBeNull();
  });

  it('moves nothing under Reduce Motion, or without view transitions', () => {
    const page = fakeScene({ 'way:ritual': 'tile' }, {});
    const name = vi.spyOn(page.scene, 'name');
    expect(
      pageTransition(nav('/', '/topics/ritual'), {
        start: start(),
        reducedMotion: true,
        scene: page.scene,
      })
    ).toBeUndefined();
    expect(
      pageTransition(nav('/', '/topics/ritual'), {
        start: undefined,
        reducedMotion: false,
        scene: page.scene,
      })
    ).toBeUndefined();
    expect(name).not.toHaveBeenCalled();
    expect(page.mark()).toBeNull();
  });

  it('leaves a navigation that is no topic’s move as the plain fade', async () => {
    const page = fakeScene({ 'way:ritual': 'tile' }, {});
    const name = vi.spyOn(page.scene, 'name');
    await pageTransition(nav('/', '/watch'), {
      start: start(),
      reducedMotion: false,
      scene: page.scene,
    });
    expect(name).not.toHaveBeenCalled();
  });
});
