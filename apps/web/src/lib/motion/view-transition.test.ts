// @vitest-environment node
/**
 * The one view-transition helper (Codex-4mxee.4.1): a new place fades in,
 * except where nothing may move.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { takeMoves } from './own-moves';
import {
  browserTransitionEnv,
  pageTransition,
  type TransitionEnv,
} from './view-transition';

function nav(from: string | null, to: string | null) {
  return {
    from: from ? ({ url: new URL(`https://org.test${from}`) } as never) : null,
    to: to ? ({ url: new URL(`https://org.test${to}`) } as never) : null,
    complete: Promise.resolve(),
  };
}

function fakeStart() {
  return vi.fn((update: () => Promise<void>) => {
    void update();
    return {
      ready: Promise.resolve(),
      finished: Promise.resolve(),
      skipTransition: vi.fn(),
    };
  });
}

describe('pageTransition, where a look draws its own moves', () => {
  const land = () => {};
  const asked = vi.fn();
  let giveBack = () => {};
  afterEach(() => {
    giveBack();
    asked.mockClear();
  });
  const take = (answer: ReturnType<Parameters<typeof takeMoves>[0]>) => {
    giveBack = takeMoves((navigation) => {
      asked(navigation);
      return answer;
    });
  };
  const env = (more: Partial<TransitionEnv> = {}): TransitionEnv => ({
    start: fakeStart(),
    reducedMotion: false,
    ...more,
  });

  it('hands Kit what runs once the new page is there, and nothing to wait for', () => {
    take({ land });
    const here = env();
    const move = nav('/', '/explore');
    expect(pageTransition(move, here)).toBe(land);
    expect(asked).toHaveBeenCalledWith(move);
    expect(here.start).not.toHaveBeenCalled();
  });

  it('fades nothing either when the look has nothing to draw', () => {
    take({});
    const here = env();
    expect(pageTransition(nav('/', '/explore'), here)).toBeUndefined();
    expect(here.start).not.toHaveBeenCalled();
  });

  it('works in a browser without view transitions', () => {
    take({ land });
    expect(
      pageTransition(nav('/', '/explore'), env({ start: undefined }))
    ).toBe(land);
  });

  it('fades as everywhere when the move is not the look’s', () => {
    take(null);
    const here = env();
    void pageTransition(nav('/', '/login'), here);
    expect(here.start).toHaveBeenCalledTimes(1);
  });

  it('is not asked for less motion, nor for a new query on the same page', () => {
    take({ land });
    expect(
      pageTransition(nav('/', '/explore'), env({ reducedMotion: true }))
    ).toBeUndefined();
    expect(pageTransition(nav('/explore', '/explore'), env())).toBeUndefined();
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('pageTransition', () => {
  it('fades between two places when the browser can and motion is welcome', async () => {
    const start = fakeStart();
    const env: TransitionEnv = { start, reducedMotion: false };

    const waiting = pageTransition(nav('/', '/explore'), env);

    expect(waiting).toBeInstanceOf(Promise);
    await waiting;
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('a fade that is skipped is no error of the page', async () => {
    const thrown = vi.fn();
    process.on('unhandledRejection', thrown);
    const start = (update: () => Promise<void>) => {
      void update();
      return {
        ready: Promise.reject(new DOMException('skipped', 'AbortError')),
        finished: Promise.resolve(),
        skipTransition: vi.fn(),
      };
    };
    await pageTransition(nav('/', '/explore'), { start, reducedMotion: false });
    // An unhandled one is told in a turn of its own.
    await new Promise((done) => setTimeout(done, 20));
    process.off('unhandledRejection', thrown);
    expect(thrown).not.toHaveBeenCalled();
  });

  it('skips the transition under reduced motion', () => {
    const start = fakeStart();
    const env: TransitionEnv = { start, reducedMotion: true };

    expect(pageTransition(nav('/', '/explore'), env)).toBeUndefined();
    expect(start).not.toHaveBeenCalled();
  });

  it('skips the transition when the browser has no view transitions', () => {
    const env: TransitionEnv = { start: undefined, reducedMotion: false };

    expect(pageTransition(nav('/', '/explore'), env)).toBeUndefined();
  });

  it('skips a change of query or hash on the same page', () => {
    const start = fakeStart();
    const env: TransitionEnv = { start, reducedMotion: false };

    expect(pageTransition(nav('/explore', '/explore'), env)).toBeUndefined();
    expect(start).not.toHaveBeenCalled();
  });

  it('skips a navigation with nowhere to go (leaving the app)', () => {
    const start = fakeStart();

    expect(
      pageTransition(nav('/', null), { start, reducedMotion: false })
    ).toBeUndefined();
  });

  it('starts none between two of the org’s places: the place fades itself', () => {
    const start = fakeStart();
    const place = (path: string) =>
      ({
        url: new URL(`https://org.test${path}`),
        route: { id: '/_org/[slug]/(space)/[kind=kind]' },
      }) as never;
    const move = {
      from: place('/watch'),
      to: place('/listen'),
      complete: Promise.resolve(),
    };

    expect(
      pageTransition(move, { start, reducedMotion: false })
    ).toBeUndefined();
    expect(start).not.toHaveBeenCalled();
  });

  it('lets the navigation go when a transition is already running', async () => {
    const start = vi.fn(() => {
      throw new DOMException('busy', 'InvalidStateError');
    });

    await expect(
      pageTransition(nav('/', '/library'), { start, reducedMotion: false })
    ).resolves.toBeUndefined();
  });
});

describe('browserTransitionEnv', () => {
  it('has no transitions where there is no document (the server)', () => {
    expect(browserTransitionEnv()).toEqual({
      start: undefined,
      reducedMotion: true,
    });
  });
});
