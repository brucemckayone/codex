/**
 * @vitest-environment jsdom
 *
 * What a place reads in the background is read after the window's load,
 * at the first idle moment or by a deadline, never before (Codex-4mxee.10.18
 * step 7: search's screen and the held pages).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inBackground } from './in-background';

let state: DocumentReadyState = 'loading';
let idle: { fn: () => void; timeout?: number } | null = null;

beforeEach(() => {
  state = 'loading';
  idle = null;
  vi.spyOn(document, 'readyState', 'get').mockImplementation(() => state);
  vi.stubGlobal(
    'requestIdleCallback',
    (fn: () => void, options?: { timeout?: number }) => {
      idle = { fn, timeout: options?.timeout };
      return 7;
    }
  );
  vi.stubGlobal('cancelIdleCallback', (id: number) => {
    if (id === 7) idle = null;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const load = () => {
  state = 'complete';
  window.dispatchEvent(new Event('load'));
};

describe('inBackground', () => {
  it('waits for the load, then for an idle moment, with a deadline', () => {
    const read = vi.fn();
    inBackground(read);
    expect(idle).toBeNull();
    load();
    expect(idle?.timeout).toBeGreaterThan(0);
    expect(read).not.toHaveBeenCalled();
    idle?.fn();
    expect(read).toHaveBeenCalledOnce();
  });

  it('after the load (a later move), waits only for the idle', () => {
    state = 'complete';
    const read = vi.fn();
    inBackground(read);
    idle?.fn();
    expect(read).toHaveBeenCalledOnce();
  });

  it('is cancelled before the load, and before the idle', () => {
    const read = vi.fn();
    inBackground(read)();
    load();
    expect(idle).toBeNull();

    state = 'complete';
    inBackground(read)();
    expect(idle).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('without an idle callback (Safari), reads a moment after the load, not before', () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestIdleCallback', undefined);
    const read = vi.fn();
    inBackground(read);
    vi.advanceTimersByTime(60_000);
    expect(read).not.toHaveBeenCalled();
    load();
    expect(read).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(read).toHaveBeenCalledOnce();
  });
});
