/**
 * Kit's navigation, stood in for, where a test draws something that is raised
 * over a page or goes to another one. `pushState` and `replaceState` write the
 * browser's own history as Kit does, so a Back is a Back; the rest does nothing
 * until a test says what.
 *
 *   vi.mock('$app/navigation', async () =>
 *     (await import('$tests/utils/kit')).navigation({ goto })
 *   );
 *   vi.mock('$app/state', () => ({ page, navigating: { to: null } }));
 */
import { vi } from 'vitest';

const written = (how: 'pushState' | 'replaceState') =>
  vi.fn((url: string, state: object) => {
    history[how]({ 'sveltekit:states': state }, '', url || location.href);
  });

export const navigation = <Own extends object>(own?: Own) => ({
  afterNavigate: vi.fn(),
  beforeNavigate: vi.fn(),
  onNavigate: vi.fn(),
  goto: vi.fn(async () => {}),
  invalidate: vi.fn(async () => {}),
  invalidateAll: vi.fn(async () => {}),
  preloadData: vi.fn(async () => {}),
  preloadCode: vi.fn(async () => {}),
  pushState: written('pushState'),
  replaceState: written('replaceState'),
  ...own,
});
