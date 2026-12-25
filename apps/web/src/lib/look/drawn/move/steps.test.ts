/**
 * A step within one page, told to the engine as a navigation: which way it
 * goes, where the page stood, and nothing at all when nobody draws moves.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Moving, takeMoves } from '$lib/motion/own-moves';
import { createSteps, createTrail } from './steps';

const { ROUTE, less } = vi.hoisted(() => ({
  ROUTE: '/_org/[slug]/(space)/journeys/[journeySlug]/dashboard',
  less: { motion: false },
}));
vi.mock('$app/state', () => ({ page: { route: { id: ROUTE } } }));
vi.mock('$lib/motion/view-transition', () => ({
  reducedMotion: () => less.motion,
}));

describe('which way the browser went', () => {
  it('is Back to where they were, and Forward to where they came from', () => {
    const trail = createTrail();
    trail.on('home', 'a');
    trail.on('a', 'b');
    expect(trail.browser('a')).toBe(true);
    expect(trail.browser('home')).toBe(true);
    expect(trail.browser('a')).toBe(false);
    expect(trail.browser('b')).toBe(false);
    expect(trail.browser('a')).toBe(true);
  });

  it('forgets what lay ahead at a press', () => {
    const trail = createTrail();
    trail.on('home', 'a');
    trail.browser('home');
    trail.on('home', 'b');
    trail.browser('home');
    expect(trail.browser('b')).toBe(false);
  });

  it('is Back to a place it does not know, and goes on from there', () => {
    const trail = createTrail();
    expect(trail.browser('a')).toBe(true);
    trail.on('a', 'b');
    expect(trail.browser('a')).toBe(true);
    // They were elsewhere in between: it begins again where they stand.
    trail.on('c', 'd');
    expect(trail.browser('c')).toBe(true);
    expect(trail.browser('d')).toBe(false);
  });
});

describe('a step', () => {
  const HOME = '/journeys/bone-deep/dashboard?at=home';
  const FORK = '/journeys/bone-deep/dashboard?at=fork';
  const land = vi.fn();
  const draw = vi.fn((_: Moving) => ({ land }));
  const jump = vi.fn();
  let steps: ReturnType<typeof createSteps>;
  let off: (() => void)[] = [];
  beforeEach(() => {
    less.motion = false;
    vi.clearAllMocks();
    vi.stubGlobal('scrollTo', jump);
    vi.stubGlobal('scrollY', 0);
    steps = createSteps();
    off = [takeMoves(draw), steps.watch()];
  });
  afterEach(() => {
    for (const end of off) end();
    vi.unstubAllGlobals();
  });
  const asked = () => draw.mock.calls.at(-1)?.[0];

  it('is asked for as a move between two addresses of the page they are on', () => {
    const event = new MouseEvent('click');
    steps.leave({ from: HOME, to: FORK, back: false, event });
    expect(asked()).toMatchObject({ type: 'link', event });
    expect(asked()?.from?.route.id).toBe(ROUTE);
    expect(asked()?.from?.url.search).toBe('?at=home');
    expect(asked()?.to?.url.search).toBe('?at=fork');
    expect(land).not.toHaveBeenCalled();
    steps.land();
    expect(land).toHaveBeenCalledTimes(1);
    // Once: the next step brings its own.
    steps.land();
    expect(land).toHaveBeenCalledTimes(1);
  });

  it('goes back at the browser’s Back, and on at its Forward', () => {
    steps.leave({ from: HOME, to: FORK, back: false });
    steps.leave({ from: FORK, to: HOME, back: true });
    expect(asked()).toMatchObject({ type: 'popstate', delta: -1 });
    steps.leave({ from: HOME, to: FORK, back: true });
    expect(asked()).toMatchObject({ type: 'popstate', delta: 1 });
  });

  it('puts the page where it stood first: Kit has scrolled it for the next view already', () => {
    vi.stubGlobal('scrollY', 640);
    // Kit's own listener, added before this one.
    dispatchEvent(new PopStateEvent('popstate'));
    vi.stubGlobal('scrollY', 0);
    draw.mockImplementationOnce(() => {
      expect(jump).toHaveBeenCalledWith({ top: 640, behavior: 'instant' });
      return { land };
    });
    steps.leave({ from: FORK, to: HOME, back: true });
    expect(draw).toHaveBeenCalledTimes(1);
    // A press has moved nothing.
    jump.mockClear();
    steps.leave({ from: HOME, to: FORK, back: false });
    expect(jump).not.toHaveBeenCalled();
  });

  it('hears the browser before Kit does', () => {
    for (const end of off.splice(1)) end();
    const order: string[] = [];
    const kit = () => {
      order.push('kit');
      vi.stubGlobal('scrollY', 0);
    };
    addEventListener('popstate', kit);
    off.push(() => removeEventListener('popstate', kit), steps.watch());
    vi.stubGlobal('scrollY', 640);
    dispatchEvent(new PopStateEvent('popstate'));
    steps.leave({ from: FORK, to: HOME, back: true });
    expect(order).toEqual(['kit']);
    expect(jump).toHaveBeenCalledWith({ top: 640, behavior: 'instant' });
  });

  it('is nothing with less motion, or while nobody draws moves', () => {
    less.motion = true;
    steps.leave({ from: HOME, to: FORK, back: false });
    less.motion = false;
    off[0]?.();
    vi.stubGlobal('scrollY', 640);
    dispatchEvent(new PopStateEvent('popstate'));
    vi.stubGlobal('scrollY', 0);
    steps.leave({ from: FORK, to: HOME, back: true });
    steps.land();
    expect(draw).not.toHaveBeenCalled();
    // And then the page is not moved either: it would be seen.
    expect(jump).not.toHaveBeenCalled();
  });
});
