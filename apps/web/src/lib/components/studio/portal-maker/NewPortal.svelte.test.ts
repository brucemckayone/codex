/** A new portal: one thing asked, made once, and a name that is never lost. */
import { DEFAULT_PORTAL_PAGE, LOOK_KEY } from '@codex/validation/pure';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShownPortal } from '$lib/portal-maker/page-talk';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const line = vi.hoisted(() => ({
  show: vi.fn(),
  go: vi.fn(),
  write: vi.fn(),
  lost: vi.fn(),
  stop: vi.fn(),
}));
const wire = vi.hoisted(() => ({ hear: (_: object) => {} }));
vi.mock('$lib/portal-maker/page-talk', async (original) => ({
  ...(await original<typeof import('$lib/portal-maker/page-talk')>()),
  talkToPage: (_: unknown, hear: (message: object) => void) => {
    wire.hear = hear;
    return line;
  },
}));

import NewPortal from './NewPortal.svelte';

let component: ReturnType<typeof mount> | null = null;
beforeEach(() => {
  vi.useFakeTimers();
  for (const name of ['clientWidth', 'clientHeight'])
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get: () => 900,
    });
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
  Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
  vi.useRealTimers();
  vi.clearAllMocks();
});

const drawn = JSON.stringify({ [LOOK_KEY]: 'drawn' });
const ORG = { id: 'o', name: 'MARROW', slug: 'of-blood-and-bones' };
type Made = { ok: true; id: string } | { ok: false; message?: string };
function start(
  make = vi.fn(async (_: string): Promise<Made> => ({ ok: true, id: 'p1' })),
  org: object = { ...ORG, brandFineTune: { tokenOverrides: drawn } }
) {
  const onmade = vi.fn();
  component = mount(NewPortal, {
    target: document.body,
    props: { org, make, onmade } as never,
  });
  flushSync();
  return { make, onmade };
}
const says = (message: object) => {
  wire.hear(message);
  flushSync();
};
const write = (title: string) => says({ say: 'typed', title });
const button = () =>
  [...document.querySelectorAll('button')].find((b) =>
    b.textContent?.includes('Make this portal')
  ) as HTMLButtonElement;
const trouble = () =>
  document.querySelector('[role="alert"]')?.textContent?.trim();
const shown = () => line.show.mock.lastCall?.[0] as ShownPortal;
const settle = async () => {
  await vi.advanceTimersByTimeAsync(0);
  flushSync();
};

describe('a new portal', () => {
  it('asks for its name on the space’s first page, and nothing else', () => {
    start();
    expect(shown()).toMatchObject({
      page: DEFAULT_PORTAL_PAGE,
      asks: 'What is it called?',
    });
    expect(shown().input.course.title).toBe('');
    expect(shown().input.stages).toEqual([]);
    expect(line.write).toHaveBeenCalled();
    write('Ash');
    expect(shown().input.course.title).toBe('Ash');
  });

  it('is on today’s page in a space that has no drawn ones', () => {
    start(undefined, { ...ORG, slug: 'studio-alpha' });
    expect(shown().page).toBe('today');
  });

  it('is made once, however often it is pressed, with its name tidied', async () => {
    let answer: (made: Made) => void = () => {};
    const make = vi.fn(
      () =>
        new Promise<Made>((resolve) => {
          answer = resolve;
        })
    );
    const { onmade } = start(make);
    write('  Quiet   water ');
    button().click();
    says({ say: 'done' });
    button().click();
    await settle();
    expect(make).toHaveBeenCalledTimes(1);
    expect(make).toHaveBeenCalledWith('Quiet water');
    expect(onmade).not.toHaveBeenCalled();
    answer({ ok: true, id: 'p9' });
    await settle();
    expect(onmade).toHaveBeenCalledWith({ id: 'p9', title: 'Quiet water' });
  });

  it('is not made without a name, says so, and stops saying it at the first letter', async () => {
    const { make } = start();
    line.write.mockClear();
    write('   ');
    button().click();
    await settle();
    expect(make).not.toHaveBeenCalled();
    expect(trouble()).toBe('Give it a name first.');
    expect(line.write).toHaveBeenCalledTimes(1);
    write('A');
    expect(trouble()).toBe('');
  });

  it('keeps the name when it could not be made, says why, and can be pressed again', async () => {
    const make = vi
      .fn<(title: string) => Promise<Made>>()
      .mockResolvedValueOnce({ ok: false, message: 'That is not yours.' })
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ok: true, id: 'p1' });
    const { onmade } = start(make as never);
    write('Ash');
    button().click();
    await settle();
    expect(trouble()).toBe('That is not yours.');
    expect(shown().input.course.title).toBe('Ash');
    button().click();
    await settle();
    expect(trouble()).toContain('Its name is still here');
    button().click();
    await settle();
    expect(onmade).toHaveBeenCalledTimes(1);
  });

  it('can be named and made when the page itself never opens', async () => {
    const { make } = start();
    vi.advanceTimersByTime(12_000);
    flushSync();
    const box = document.querySelector('input') as HTMLInputElement;
    expect(box.closest('label')?.textContent).toContain('What is it called?');
    box.value = 'Ash';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    box.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    await settle();
    expect(make).toHaveBeenCalledWith('Ash');
  });
});
