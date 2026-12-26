/**
 * One step in history for what is raised over a page: taken back exactly once,
 * whichever way it is left. The browser's history is real here (jsdom keeps
 * one, and answers a Back in its own time); Kit is stood in for by the little
 * of it that writes history, in the order the real one does it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

type State = { raised?: number; frame?: string };
type Move = {
  type: string;
  from: { url: URL };
  to: { url: URL } | null;
  willUnload: boolean;
  event?: Event;
  cancel: () => void;
};
const kit = vi.hoisted(() => {
  const STATES = 'sveltekit:states';
  const kit = {
    page: { state: {} as State },
    navigating: { to: null as { url: URL } | null },
    before: new Set<(move: Move) => void>(),
    after: new Set<() => void>(),
    /** How long a page takes to load. */
    takes: 0,
    token: {} as object,
    write(how: 'pushState' | 'replaceState', url: string, state: State) {
      history[how]({ [STATES]: state }, '', url || location.href);
      kit.page.state = state;
    },
    async go(
      type: string,
      url: URL,
      how: { replaceState?: boolean } = {},
      event?: Event
    ) {
      let blocked = false;
      const token = {};
      const was = kit.token;
      kit.token = token;
      // A pressed link is drawn as pressed first; only then is anybody asked.
      if (type === 'link') await new Promise((done) => setTimeout(done));
      else await Promise.resolve();
      // Kit asks nobody while it is on its way somewhere already.
      if (!kit.navigating.to) {
        for (const ask of kit.before) {
          ask({
            type,
            from: { url: new URL(location.href) },
            to: { url },
            willUnload: false,
            event,
            cancel: () => {
              blocked = true;
            },
          });
        }
      }
      if (blocked) {
        kit.token = was;
        return;
      }
      kit.navigating.to = { url };
      await new Promise((done) => setTimeout(done, kit.takes));
      if (kit.token !== token) return;
      kit.write(how.replaceState ? 'replaceState' : 'pushState', url.href, {});
      for (const tell of kit.after) tell();
      kit.navigating.to = null;
    },
  };
  return kit;
});
vi.mock('$app/state', () => ({ page: kit.page, navigating: kit.navigating }));
vi.mock('$app/navigation', async () => {
  const { onMount } = await import('svelte');
  const hear =
    <T>(all: Set<T>) =>
    (one: T) =>
      onMount(() => {
        all.add(one);
        return () => all.delete(one);
      });
  return {
    beforeNavigate: hear(kit.before),
    afterNavigate: hear(kit.after),
    pushState: (url: string, state: State) =>
      kit.write('pushState', url, state),
    goto: vi.fn((href: string, how: { replaceState?: boolean }) =>
      kit.go('goto', new URL(href, location.href), how)
    ),
  };
});

import StepHarness from './StepHarness.test.svelte';
import { onceBack, onceStill } from './step.svelte';

// Kit's own listeners, there before any step is.
addEventListener('popstate', () => {
  kit.page.state = history.state?.['sveltekit:states'] ?? {};
});
document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest('a');
  if (!link || event.defaultPrevented) return;
  event.preventDefault();
  if (link.origin !== location.origin) {
    for (const ask of kit.before) {
      ask({
        type: 'link',
        from: { url: new URL(location.href) },
        to: { url: new URL(link.href) },
        willUnload: true,
        event,
        cancel: () => {},
      });
    }
    return;
  }
  const replaceState = link.hasAttribute('data-sveltekit-replacestate');
  void kit.go('link', new URL(link.href), { replaceState }, event);
});

const up = $state({ sheet: false, menu: false });
let mounted: ReturnType<typeof mount> | null = null;

async function rest(ms = 40) {
  flushSync();
  await new Promise((done) => setTimeout(done, ms));
  flushSync();
}
const here = () =>
  `${location.pathname}${location.search}${
    history.state?.['sveltekit:states']?.raised
      ? ` +${history.state['sveltekit:states'].raised}`
      : ''
  }`;
/** The browser's Back, and whatever we do on it: until it has been still for a moment, however busy this Mac is. */
async function browserBack() {
  let last = 0;
  const heard = () => {
    last = performance.now();
  };
  addEventListener('popstate', heard);
  const asked = performance.now();
  history.back();
  do await rest();
  while (
    last ? performance.now() - last < 40 : performance.now() - asked < 600
  );
  removeEventListener('popstate', heard);
  return here();
}
function link(href: string, replace = false) {
  const a = document.createElement('a');
  a.href = href;
  if (replace) a.setAttribute('data-sveltekit-replacestate', '');
  document.body.appendChild(a);
  return a;
}
async function raise(...names: (keyof typeof up)[]) {
  for (const name of names) {
    up[name] = true;
    await rest();
  }
}

beforeEach(async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  kit.takes = 0;
  kit.write('pushState', '/before', {});
  kit.write('pushState', '/here', {});
  mounted = mount(StepHarness, { target: document.body, props: { up } });
  await rest();
});
afterEach(async () => {
  up.sheet = false;
  up.menu = false;
  await rest();
  if (mounted) await unmount(mounted);
  mounted = null;
  await rest();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('what is raised', () => {
  it('has a step, and only while it is up', async () => {
    expect(here()).toBe('/here');
    await raise('sheet');
    expect(here()).toBe('/here +1');
  });

  // Whoever closes it says nothing of history: these are all the ways there are.
  const ways: Record<string, () => unknown> = {
    'its Close, Escape, a pull, or a wider window': () => {
      up.sheet = false;
    },
    'the browser’s Back': () => history.back(),
    'twice at once': () => {
      up.sheet = false;
      flushSync();
      up.sheet = false;
      flushSync();
    },
    'its Close and the browser’s Back at once': async () => {
      up.sheet = false;
      flushSync();
      await new Promise((done) => setTimeout(done));
    },
    'the page it is on, gone': async () => {
      if (mounted) await unmount(mounted);
      mounted = null;
    },
  };
  for (const [way, put] of Object.entries(ways)) {
    it(`put away by ${way}: its step is off, once, and the next Back leaves`, async () => {
      await raise('sheet');
      await put();
      await rest();
      expect(up.sheet && mounted).toBeFalsy();
      expect(here()).toBe('/here');
      expect(await browserBack()).toBe('/before');
    });
  }

  it('put away and up again before the browser has answered: it has one step', async () => {
    await raise('sheet');
    up.sheet = false;
    flushSync();
    await new Promise((done) => setTimeout(done));
    up.sheet = true;
    await rest();
    expect(here()).toBe('/here +1');
    expect(await browserBack()).toBe('/here');
    expect(up.sheet).toBe(false);
    expect(await browserBack()).toBe('/before');
  });

  it('one over another: a Back for each', async () => {
    await raise('sheet', 'menu');
    expect(here()).toBe('/here +2');
    expect(await browserBack()).toBe('/here +1');
    expect(up).toEqual({ sheet: true, menu: false });
    expect(await browserBack()).toBe('/here');
    expect(up).toEqual({ sheet: false, menu: false });
    expect(await browserBack()).toBe('/before');
  });

  it('one over another, both put away at once: both steps, in one', async () => {
    await raise('sheet', 'menu');
    const asked = vi.spyOn(history, 'go');
    up.sheet = false;
    up.menu = false;
    await rest();
    expect(asked.mock.calls).toEqual([[-2]]);
    expect(here()).toBe('/here');
    expect(await browserBack()).toBe('/before');
  });

  it('the lower one first: its step goes with the upper one’s', async () => {
    await raise('sheet', 'menu');
    up.sheet = false;
    await rest();
    expect(up.menu).toBe(true);
    up.menu = false;
    await rest();
    expect(here()).toBe('/here');
    expect(await browserBack()).toBe('/before');
  });

  it('Forward to a step whose thing is gone does no harm', async () => {
    await raise('sheet');
    await browserBack();
    history.forward();
    await rest(60);
    expect(up.sheet).toBe(false);
    expect(here()).toBe('/here');
    expect(await browserBack()).toBe('/before');
  });

  it('a scroll as it is put away begins once its step is back, and not before', async () => {
    await raise('sheet');
    const at: string[] = [];
    up.sheet = false;
    onceStill(() => at.push(here()));
    expect(at).toEqual([]);
    await rest(80);
    expect(at).toEqual(['/here']);
    // Nothing was up: at once.
    onceStill(() => at.push('again'));
    await rest(5);
    expect(at).toEqual(['/here', 'again']);
  });

  it('leaves the page where it was scrolled to meanwhile', async () => {
    await raise('menu');
    vi.stubGlobal('pageYOffset', 640);
    up.menu = false;
    await rest();
    expect(window.scrollTo).toHaveBeenLastCalledWith({
      left: 0,
      top: 640,
      behavior: 'instant',
    });
    vi.unstubAllGlobals();
  });

  it('keeps count though Kit empties the state behind the page', async () => {
    await raise('sheet');
    kit.page.state = {};
    up.sheet = false;
    await rest();
    expect(here()).toBe('/here');
    expect(await browserBack()).toBe('/before');
  });
});

describe('going somewhere from what is raised', () => {
  it('by a link that puts it away: the page goes on top of the one they are on', async () => {
    await raise('menu');
    const a = link('/there');
    a.addEventListener('click', () => {
      up.menu = false;
    });
    a.click();
    await rest(80);
    expect(here()).toBe('/there');
    expect(await browserBack()).toBe('/here');
    expect(await browserBack()).toBe('/before');
  });

  it('by a link pressed twice: once', async () => {
    await raise('menu');
    kit.takes = 30;
    const a = link('/there');
    a.addEventListener('click', () => {
      up.menu = false;
    });
    a.click();
    a.click();
    await rest(5);
    a.click();
    await rest(160);
    expect(here()).toBe('/there');
    expect(await browserBack()).toBe('/here');
    expect(await browserBack()).toBe('/before');
  });

  it('by a choice that takes the page’s place: it stays up, and Back puts it down with the choice made', async () => {
    await raise('sheet');
    link('/here?type=video', true).click();
    await rest(80);
    link('/here?type=audio', true).click();
    await rest(80);
    expect(up.sheet).toBe(true);
    expect(here()).toBe('/here?type=audio +1');
    expect(await browserBack()).toBe('/here?type=audio');
    expect(up.sheet).toBe(false);
    expect(await browserBack()).toBe('/before');
  });

  it('by the first choice, a step of its own, which the press marks as the last: Back takes it off', async () => {
    await raise('sheet');
    const first = link('/here?type=video');
    first.addEventListener('click', () => {
      // As the filter's sheet does: from now on a choice takes the place.
      first.setAttribute('data-sveltekit-replacestate', '');
    });
    first.click();
    await rest(80);
    link('/here?type=audio', true).click();
    await rest(80);
    expect(here()).toBe('/here?type=audio +1');
    expect(await browserBack()).toBe('/here?type=audio');
    expect(await browserBack()).toBe('/here');
    expect(await browserBack()).toBe('/before');
  });

  it('by two choices, the second before the first has come: the same', async () => {
    await raise('sheet');
    kit.takes = 40;
    link('/here?type=video', true).click();
    await rest(20);
    link('/here?type=audio', true).click();
    await rest(200);
    expect(here()).toBe('/here?type=audio +1');
    expect(await browserBack()).toBe('/here?type=audio');
    expect(await browserBack()).toBe('/before');
  });

  it('by the page’s own address catching up (`goto` on the same page): in its place', async () => {
    await raise('sheet');
    void kit.go('goto', new URL('/here?q=smoke', location.href));
    await rest(80);
    expect(here()).toBe('/here?q=smoke +1');
    await browserBack();
    expect(await browserBack()).toBe('/before');
  });

  it('by Up next, which takes the page’s place: Back is the page before, once', async () => {
    await raise('sheet');
    dispatchEvent(new CustomEvent('player:follow', { detail: '/next' }));
    void kit.go('goto', new URL('/next', location.href), {
      replaceState: true,
    });
    await rest(80);
    // The whole screen stays up as the next piece's page comes under it.
    expect(here()).toBe('/next +1');
    expect(await browserBack()).toBe('/next');
    expect(up.sheet).toBe(false);
    expect(await browserBack()).toBe('/before');
  });

  it('by a step of the page’s own (`onceBack`)', async () => {
    await raise('sheet');
    onceBack(() => kit.write('pushState', '/here?at=2', {}));
    up.sheet = false;
    await rest();
    expect(here()).toBe('/here?at=2');
    expect(await browserBack()).toBe('/here');
    expect(await browserBack()).toBe('/before');
    // With nothing up it is done at once.
    const done = vi.fn();
    onceBack(done);
    expect(done).toHaveBeenCalledOnce();
    await rest();
  });

  it('to another site: nothing is asked of the history while they leave', async () => {
    await raise('menu');
    const back = vi.spyOn(history, 'go');
    const a = link('https://elsewhere.test/');
    a.addEventListener('click', () => {
      // As the browser does between two listeners.
      up.menu = false;
      flushSync();
    });
    a.click();
    await rest();
    expect(back).not.toHaveBeenCalled();
    // And back from there, to the page as the browser had kept it.
    dispatchEvent(new Event('pageshow'));
    await rest();
    expect(here()).toBe('/here');
    expect(await browserBack()).toBe('/before');
  });

  it('something raised while a page is on its way waits for it', async () => {
    kit.takes = 40;
    link('/there').click();
    await rest(10);
    await raise('sheet');
    await rest(80);
    expect(here()).toBe('/there +1');
    expect(await browserBack()).toBe('/there');
    expect(await browserBack()).toBe('/here');
  });
});

describe('when the browser is not as one would have it', () => {
  it('it never says that it went back: they go all the same', async () => {
    await raise('sheet');
    const silent = vi.spyOn(history, 'go').mockImplementation(() => {});
    const go = vi.fn();
    onceBack(go);
    up.sheet = false;
    await rest(1200);
    expect(go).not.toHaveBeenCalled();
    await rest(600);
    expect(go).toHaveBeenCalledOnce();
    silent.mockRestore();
    history.back();
    await rest();
  });

  it('it is slow to go back: they wait for it, and go from where it stood', async () => {
    await raise('sheet');
    const back = history.go.bind(history);
    const slow = vi.spyOn(history, 'go').mockImplementation((steps) => {
      setTimeout(() => back(steps), 700);
    });
    link('/there').click();
    await rest(550);
    expect(here()).toBe('/here +1');
    await rest(400);
    slow.mockRestore();
    // It was not put away, so it stands over the new page.
    expect(here()).toBe('/there +1');
    expect(await browserBack()).toBe('/there');
    expect(await browserBack()).toBe('/here');
    expect(await browserBack()).toBe('/before');
  });

  describe('it says that they leave, and they do not (a `mailto:`, a download)', () => {
    /** The browser's `beforeunload`, as Kit tells it. */
    const saysTheyLeave = () => {
      for (const ask of kit.before) {
        ask({
          type: 'leave',
          from: { url: new URL(location.href) },
          to: null,
          willUnload: true,
          cancel: () => {},
        });
      }
    };

    it.each([
      ['the page has the focus again', () => dispatchEvent(new Event('focus'))],
      [
        'it is in sight again',
        () => document.dispatchEvent(new Event('visibilitychange')),
      ],
      [
        'they press something',
        () => document.body.dispatchEvent(new Event('pointerdown')),
      ],
      [
        'they press a key',
        () => document.body.dispatchEvent(new Event('keydown')),
      ],
    ])('%s: its step is off as it is put away', async (_what, here_) => {
      await raise('sheet');
      saysTheyLeave();
      here_();
      up.sheet = false;
      await rest();
      expect(here()).toBe('/here');
      expect(await browserBack()).toBe('/before');
    });

    it('put away before they are seen again: it is off then', async () => {
      await raise('sheet');
      saysTheyLeave();
      up.sheet = false;
      await rest();
      dispatchEvent(new Event('focus'));
      await rest();
      expect(here()).toBe('/here');
    });

    it('nothing tells that they stayed: the first Back is the page before all the same', async () => {
      await raise('sheet');
      saysTheyLeave();
      up.sheet = false;
      await rest();
      history.back();
      await rest(80);
      expect(here()).toBe('/before');
    });

    it('nor does a link on the page do nothing', async () => {
      await raise('sheet');
      saysTheyLeave();
      up.sheet = false;
      await rest();
      link('/there').click();
      await rest(80);
      expect(here()).toBe('/there');
      expect(await browserBack()).toBe('/here');
    });
  });

  it('the page is loaded again with the Menu open: its step goes too, and Search’s stays', async () => {
    const frame = () => history.state?.['sveltekit:states']?.frame;
    if (mounted) await unmount(mounted);
    kit.write('pushState', '', { frame: 'search' });
    kit.page.state = {};
    mounted = mount(StepHarness, { target: document.body, props: { up } });
    await rest(60);
    expect(frame()).toBe('search');
    await unmount(mounted);
    kit.write('pushState', '', { frame: 'you' });
    kit.page.state = {};
    mounted = mount(StepHarness, { target: document.body, props: { up } });
    await rest(60);
    expect(frame()).toBe('search');
  });

  it('the page is loaded again at a step: it goes back to where its thing stood', async () => {
    if (mounted) await unmount(mounted);
    kit.write('pushState', '', { raised: 1 });
    kit.page.state = {};
    mounted = mount(StepHarness, { target: document.body, props: { up } });
    await rest(60);
    expect(here()).toBe('/here');
    expect(await browserBack()).toBe('/before');
  });
});
