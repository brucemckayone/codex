/**
 * With no line the page stays, and says so once (Codex-bcc8q). What keeps the
 * page is our Kit patch (`kit-stays-with-no-line.test.ts`); this is what the
 * person is told, and the links that never reach it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface Leaving {
  type: string;
  willUnload: boolean;
  to: { url: URL } | null;
  cancel: () => void;
}
const kit = vi.hoisted(() => ({
  before: (_: unknown) => {},
  after: () => {},
  mounted: () => () => {},
  goto: vi.fn(),
}));
vi.mock('svelte', async (real) => ({
  ...(await real<typeof import('svelte')>()),
  onMount: (run: () => () => void) => {
    kit.mounted = run;
  },
}));
vi.mock('$app/navigation', () => ({
  beforeNavigate: (run: (leaving: unknown) => void) => {
    kit.before = run;
  },
  afterNavigate: (run: () => void) => {
    kit.after = run;
  },
  goto: kit.goto,
}));
const shown = vi.hoisted(() => ({ add: vi.fn(), dismiss: vi.fn() }));
vi.mock('$lib/components/ui/Toast', () => ({ toast: shown }));

import * as m from '$paraglide/messages';
import { NO_LINE, staysWithNoLine } from '../no-line';

let done = () => {};
let n = 0;
beforeEach(() => {
  shown.add.mockImplementation(() => ({ id: `t${++n}` }));
  staysWithNoLine();
  done = kit.mounted();
});
afterEach(() => {
  done();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  n = 0;
});

const line = (there: boolean) =>
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(there);
const didNotOpen = (href: string) =>
  window.dispatchEvent(new CustomEvent(NO_LINE, { detail: { href } }));
const tryAgain = () => shown.add.mock.lastCall?.[0].action.onPress();
function leave(over: Partial<Leaving>) {
  const cancel = vi.fn();
  kit.before({
    type: 'link',
    willUnload: true,
    to: { url: new URL('https://studio.example.test/') },
    cancel,
    ...over,
  });
  return cancel;
}

describe('a page that did not open', () => {
  it('is said, with a way to ask for it again', () => {
    didNotOpen(`${location.origin}/about`);
    expect(shown.add).toHaveBeenCalledOnce();
    expect(shown.add.mock.lastCall?.[0]).toMatchObject({
      title: m.no_line_stayed(),
      action: { label: m.common_try_again() },
    });
    tryAgain();
    expect(kit.goto).toHaveBeenCalledWith(`${location.origin}/about`);
  });

  it('is said once: the next takes the place of the last', () => {
    didNotOpen(`${location.origin}/a`);
    didNotOpen(`${location.origin}/b`);
    expect(shown.dismiss).toHaveBeenCalledWith('t1');
    tryAgain();
    expect(kit.goto).toHaveBeenLastCalledWith(`${location.origin}/b`);
  });

  it('is no longer said once they are on another page', () => {
    didNotOpen(`${location.origin}/a`);
    kit.after();
    expect(shown.dismiss).toHaveBeenCalledWith('t1');
  });
});

describe('a link that leaves the app', () => {
  it('is held back with no line, and said', () => {
    line(false);
    expect(leave({})).toHaveBeenCalledOnce();
    expect(shown.add).toHaveBeenCalledOnce();
    // Still none: it says so again, and does not go to the browser's page.
    tryAgain();
    expect(shown.add).toHaveBeenCalledTimes(2);
    expect(kit.goto).not.toHaveBeenCalled();
  });

  it.each([
    ['there is a line', true, {}],
    [
      'it stays in the app, which the patch answers',
      false,
      { willUnload: false },
    ],
    ['it is a mail', false, { to: { url: new URL('mailto:a@b.test') } }],
    ['the tab is being closed', false, { type: 'leave', to: null }],
  ])('goes where %s', (_, there, over) => {
    line(there as boolean);
    expect(leave(over as Partial<Leaving>)).not.toHaveBeenCalled();
    expect(shown.add).not.toHaveBeenCalled();
  });
});
