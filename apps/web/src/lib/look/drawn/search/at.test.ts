import { beforeEach, describe, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({
  landed: null as ((navigation: { type: string }) => void) | null,
}));
vi.mock('$app/state', () => ({ page: { state: {} } }));
vi.mock('$app/navigation', () => ({
  afterNavigate: (fn: (navigation: { type: string }) => void) => {
    app.landed = fn;
  },
  replaceState: (url: string) => history.replaceState(null, '', url),
}));

import { onSought, soughtNow } from './at';

const enter = (address: string, type = 'enter') => {
  history.replaceState(null, '', address);
  const open = vi.fn();
  onSought(open);
  app.landed?.({ type });
  return open;
};

describe('a page entered at the address of a search', () => {
  beforeEach(() => void soughtNow());

  it('opens Search with it, and keeps an address of its own', () => {
    const open = enter('/explore?kind=video#search=smoke');
    expect(open).toHaveBeenCalledOnce();
    expect(location.pathname + location.search + location.hash).toBe(
      '/explore?kind=video'
    );
    expect(soughtNow()).toBe('#search=smoke');
    // Once: opened again from its button, it begins afresh.
    expect(soughtNow()).toBe('');
  });

  it('opens nothing at any other address, and leaves its mark alone', () => {
    expect(enter('/explore#comments')).not.toHaveBeenCalled();
    expect(location.hash).toBe('#comments');
  });

  it('is not for Back: the step it lands on opens what was open', () => {
    expect(enter('/explore#search=smoke', 'popstate')).not.toHaveBeenCalled();
    expect(location.hash).toBe('#search=smoke');
  });
});
