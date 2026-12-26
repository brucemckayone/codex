/**
 * What the drawing holds, and that it lets go of it: a worker for each part,
 * and the press that waits for its ring. And that a page with no WebGL2 keeps
 * its still pictures. The picture itself is not seen here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { beginButton } from './begin';
import { landCrew } from './jobs';
import { startLand } from './world';

class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  asked: unknown;
  ended = false;
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(asked: unknown) {
    this.asked = asked;
  }
  terminate() {
    this.ended = true;
  }
}

beforeEach(() => {
  FakeWorker.all = [];
  vi.stubGlobal('Worker', FakeWorker);
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('the workers', () => {
  const plan = { n: 4, way: 'wide' } as const;

  it('are one for each part, and gone when it has answered', async () => {
    const work = landCrew(new AbortController().signal);
    const answer = work('someone', plan);
    const [worker] = FakeWorker.all;
    expect(worker?.asked).toEqual({ what: 'someone', plan });
    worker?.onmessage?.({ data: { w: 1 } });
    expect(await answer).toEqual({ w: 1 });
    expect(worker?.ended).toBe(true);
  });

  it('answer nothing when they fail, and the rest goes on', async () => {
    const work = landCrew(new AbortController().signal);
    const answer = work('someone', plan);
    FakeWorker.all[0]?.onerror?.({ message: 'out of memory' });
    expect(await answer).toBeNull();
    expect(FakeWorker.all[0]?.ended).toBe(true);
  });

  it('are let go of when they leave, and never answer after it', async () => {
    const leaving = new AbortController();
    const work = landCrew(leaving.signal);
    const heard = vi.fn();
    void work('someone', plan).then(heard);
    leaving.abort();
    expect(FakeWorker.all[0]?.ended).toBe(true);
    FakeWorker.all[0]?.onmessage?.({ data: {} });
    void work('someone', plan).then(heard);
    await Promise.resolve();
    expect(heard).not.toHaveBeenCalled();
    expect(FakeWorker.all).toHaveLength(1);
  });
});

describe('Begin', () => {
  let left: AbortController[] = [];
  afterEach(() => {
    for (const one of left) one.abort();
    left = [];
  });
  function part(tag: 'a' | 'button', drawn = true) {
    const section = document.createElement('section');
    const it = document.createElement(tag);
    it.className = 'fp-begin__b';
    if (tag === 'a') it.setAttribute('href', '/register');
    it.appendChild(document.createElement('span'));
    section.appendChild(it);
    document.body.appendChild(section);
    const leaving = new AbortController();
    left.push(leaving);
    const at = beginButton(section, {
      gone: leaving.signal,
      still: false,
      corner: () => ({ x: 0, y: 0 }),
      wake: () => {},
      drawn: () => drawn,
    });
    /** Clicks that came through to whoever follows links. */
    const followed = vi.fn((event: Event) => event.preventDefault());
    const heard = (event: Event) => {
      if (!event.defaultPrevented) followed(event);
    };
    document.addEventListener('click', heard, { signal: leaving.signal });
    const press = (more: MouseEventInit = {}) =>
      it.firstElementChild?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, ...more })
      );
    return { at, followed, press, leaving };
  }
  const box = { x: 0, y: 0, w: 100, h: 100 };

  it('goes once its ring has run', () => {
    vi.useFakeTimers();
    const { at, followed, press } = part('a');
    press();
    expect(followed).not.toHaveBeenCalled();
    expect(at(box, 1).button[1]).toBe(1);
    expect(at(box, 1).ring[3]).toBeGreaterThan(0);
    vi.advanceTimersByTime(600);
    expect(followed).toHaveBeenCalledOnce();
  });

  it('is left to the browser with a key held, and where nothing is drawn', () => {
    vi.useFakeTimers();
    const held = part('a');
    held.press({ metaKey: true });
    expect(held.followed).toHaveBeenCalledOnce();
    held.leaving.abort();
    const plain = part('a', false);
    plain.press();
    expect(plain.followed).toHaveBeenCalledOnce();
  });

  it('does not wait where it joins them here', () => {
    vi.useFakeTimers();
    const { followed, press } = part('button');
    press();
    expect(followed).toHaveBeenCalledOnce();
  });

  it('goes nowhere once they have left the page', () => {
    vi.useFakeTimers();
    const { followed, press, leaving } = part('a');
    press();
    leaving.abort();
    vi.advanceTimersByTime(600);
    expect(followed).not.toHaveBeenCalled();
  });
});

describe('a page where it cannot be drawn', () => {
  it('keeps its still pictures', async () => {
    const root = document.createElement('div');
    const canvas = document.createElement('canvas');
    canvas.className = 'fp-world';
    canvas.getContext = () => null;
    root.appendChild(canvas);
    document.body.appendChild(root);
    const land = startLand(root);
    await vi.waitFor(() => expect(root.dataset.still).toBe(''));
    expect(root.dataset.drawn).toBeUndefined();
    land?.cover(true);
    land?.stop();
  });
});
