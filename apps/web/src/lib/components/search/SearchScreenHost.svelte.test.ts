/**
 * The search screen is read in the background (Codex-4mxee.10.18 step 6;
 * owner 2026-12-19): not in the frame's first script, read once the page has
 * settled or when a Search button is pointed at, and, asked for before it is
 * in, its frame waits as the shared wait does (`Awaits`) and it opens there
 * with the press it missed. The weight it takes off every place is counted by
 * the weight check; here, when it is read and what is drawn meanwhile.
 *
 * The host keeps the screen for the whole visit, so each test reads every
 * module afresh (`resetModules`), svelte with them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchMotion } from './search-motion';

const seen = vi.hoisted(() => ({
  reads: 0,
  gate: null as Promise<void> | null,
}));

vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/components/ui/Skeleton/arrive', () => ({
  part: (_root: Element, _late: boolean, write: () => void) => write(),
}));

let idle: (() => void) | null = null;
let letIn: () => void = () => undefined;
let cleanup: (() => void) | null = null;

beforeEach(() => {
  vi.resetModules();
  seen.reads = 0;
  seen.gate = new Promise((done) => {
    letIn = done;
  });
  // The screen as it arrives: counted, and held until the test lets it in.
  // Registered afresh each test, so it is read afresh with everything else.
  vi.doMock('$lib/components/search/SearchScreen.svelte', async () => {
    seen.reads++;
    await seen.gate;
    return import('./__fixtures__/SearchScreenStub.test.svelte');
  });
  idle = null;
  vi.stubGlobal('requestIdleCallback', (fn: () => void) => {
    idle = fn;
    return 1;
  });
  vi.stubGlobal('cancelIdleCallback', () => undefined);
});

afterEach(async () => {
  cleanup?.();
  cleanup = null;
  document.body.replaceChildren();
  // A test can end with the screen still being read. Let it finish: the next
  // test's `resetModules` under a half-read module gives it a svelte with
  // nothing in it ("from_html is not a function", on a slow machine).
  letIn();
  await vi.dynamicImportSettled();
  vi.unstubAllGlobals();
});

async function draw(motion?: SearchMotion) {
  const svelte = await import('svelte');
  const { default: Harness } = await import(
    './__fixtures__/SearchScreenHostHarness.test.svelte'
  );
  const target = document.createElement('div');
  document.body.appendChild(target);
  const mounted = svelte.mount(Harness, { target, props: { motion } });
  cleanup = () => svelte.unmount(mounted);
  svelte.flushSync();
  if (document.readyState !== 'complete')
    window.dispatchEvent(new Event('load'));
  /** Run what is due, and what it schedules. */
  const settle = async () => {
    svelte.flushSync();
    await new Promise((done) => setTimeout(done, 0));
    svelte.flushSync();
  };
  /** Until `check` holds: the screen's read is a module read, a few turns away. */
  const until = (check: () => void) =>
    vi.waitFor(() => {
      svelte.flushSync();
      check();
    });
  const button = target.querySelector<HTMLButtonElement>('.action-bar__search');
  const shown = () => target.querySelector('output')?.textContent;
  return { target, settle, until, button, shown };
}

describe('SearchScreenHost', () => {
  it('reads nothing until the page has settled, then reads it but draws nothing', async () => {
    const { target, settle } = await draw();
    await settle();
    expect(seen.reads).toBe(0);
    expect(target.querySelector('.stub-screen')).toBeNull();

    idle?.();
    letIn();
    await vi.waitFor(() => expect(seen.reads).toBe(1));
    await settle();
    await settle();
    // In, but not drawn: shut, it is elements the page never shows (step 9).
    expect(target.querySelector('.stub-screen')).toBeNull();
    expect(target.querySelector('.srw')).toBeNull();
  });

  it('a Search button pointed at reads it at once, and draws it shut', async () => {
    const { target, button, until } = await draw();
    button?.dispatchEvent(new Event('pointerover', { bubbles: true }));
    await until(() => expect(seen.reads).toBe(1));
    letIn();
    await until(() =>
      expect(target.querySelector('.stub-screen')).not.toBeNull()
    );
    const screen = target.querySelector('.stub-screen');
    expect(screen?.hasAttribute('data-open')).toBe(false);
    expect(target.querySelector('.srw')).toBeNull();
  });

  it('read in the background, it is drawn once a Search button is near', async () => {
    const { target, button, settle, until } = await draw();
    idle?.();
    letIn();
    await vi.waitFor(() => expect(seen.reads).toBe(1));
    await settle();
    expect(target.querySelector('.stub-screen')).toBeNull();
    button?.dispatchEvent(new Event('focusin', { bubbles: true }));
    await until(() =>
      expect(target.querySelector('.stub-screen')).not.toBeNull()
    );
    expect(
      target.querySelector('.stub-screen')?.hasAttribute('data-open')
    ).toBe(false);
  });

  it('pressed before it is in: its frame waits, then it opens there, with the press', async () => {
    const { target, button, settle, until } = await draw();
    button?.click();
    await settle();
    expect(target.querySelector('.srw')).not.toBeNull();
    expect(target.querySelector('[aria-busy="true"]')).not.toBeNull();
    await until(() => expect(seen.reads).toBe(1));
    expect(target.querySelector('.stub-screen')).toBeNull();

    letIn();
    await until(() =>
      expect(target.querySelector('.stub-screen')).not.toBeNull()
    );
    expect(target.querySelector('.srw')).toBeNull();
    const screen = target.querySelector('.stub-screen');
    expect(screen?.hasAttribute('data-open')).toBe(true);
    expect(screen?.getAttribute('data-early')).toBe('action-bar__search');
  });

  it('a key that opens it opens it before it is in', async () => {
    const { target, settle, until, shown } = await draw();
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: '/', cancelable: true })
    );
    await settle();
    expect(shown()).toBe('open');
    expect(target.querySelector('.srw')).not.toBeNull();
    await until(() => expect(seen.reads).toBe(1));

    letIn();
    await until(() =>
      expect(
        target.querySelector('.stub-screen')?.hasAttribute('data-open')
      ).toBe(true)
    );
  });

  it('Esc closes its frame while it waits, as it closes the screen', async () => {
    const { target, settle, shown } = await draw();
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: '/', cancelable: true })
    );
    await settle();
    expect(target.querySelector('.srw')).not.toBeNull();
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    );
    await settle();
    expect(shown()).toBe('shut');
    expect(target.querySelector('.srw')).toBeNull();
  });

  describe('where a look has a search of its own', () => {
    const itsOwn = () => {
      let enter = () => {};
      const screen = vi.fn(async () => {
        const { default: Stub } = await import(
          './__fixtures__/SearchScreenStub.test.svelte'
        );
        return Stub as unknown as Awaited<
          ReturnType<NonNullable<SearchMotion['screen']>>
        >;
      });
      const motion: SearchMotion = {
        open: () => {},
        close: async () => {},
        screen,
        onSought: (open) => {
          enter = open;
        },
      };
      return { motion, screen, enter: () => enter() };
    };

    it('reads that one, once, and never today’s', async () => {
      const its = itsOwn();
      const { target, button, until } = await draw(its.motion);
      button?.click();
      await until(() =>
        expect(
          target.querySelector('.stub-screen')?.hasAttribute('data-open')
        ).toBe(true)
      );
      expect(its.screen).toHaveBeenCalledOnce();
      expect(seen.reads).toBe(0);
    });

    it('may ask to be read only when somebody goes for it', async () => {
      const its = itsOwn();
      const { target, button, settle, until } = await draw({
        ...its.motion,
        onlyWhenAsked: true,
      });
      await settle();
      // Nothing waits for an idle moment, and none that comes reads it.
      expect(idle).toBeNull();
      expect(its.screen).not.toHaveBeenCalled();
      button?.dispatchEvent(new Event('pointerover', { bubbles: true }));
      await until(() => expect(its.screen).toHaveBeenCalledOnce());
      await until(() =>
        expect(target.querySelector('.stub-screen')).not.toBeNull()
      );
    });

    it('opens when a page is entered at the address of a search', async () => {
      const its = itsOwn();
      const { target, until, shown } = await draw(its.motion);
      expect(shown()).toBe('shut');
      its.enter();
      await until(() => expect(shown()).toBe('open'));
      await until(() =>
        expect(
          target.querySelector('.stub-screen')?.hasAttribute('data-open')
        ).toBe(true)
      );
    });
  });
});
