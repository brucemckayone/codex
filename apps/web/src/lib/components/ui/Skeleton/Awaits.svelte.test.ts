/**
 * Awaits, the one way an org page draws a part it has not read yet
 * (Codex-4mxee.10.18 step 6): a part in already is drawn at once, with no
 * shape; one waiting stands its shapes; one that lands is handed to the
 * arrival (`arrive.ts`, `part()`) with its shapes still drawn, so they can
 * become it. The arrival itself is measured in a browser
 * (`scroll-shift-e10k.cjs`); here, only what it is handed and when.
 */
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({
  parts: [] as { shapes: number; drawn: string; late: boolean }[],
}));

vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/components/ui/Skeleton/arrive', () => ({
  part: (root: Element, late: boolean, write: () => void) => {
    seen.parts.push({
      shapes: root.querySelectorAll('.skeleton').length,
      drawn: root.textContent ?? '',
      late,
    });
    write();
  },
}));

const { default: Awaits } = await import('./Awaits.svelte');
const { PENDING } = await import('./pending');

const waiting = createRawSnippet(() => ({
  render: () => '<i class="skeleton"></i>',
}));
const children = createRawSnippet((read: () => unknown) => ({
  render: () => `<p>${String(read())}</p>`,
  setup: (p: Element) => {
    $effect(() => {
      p.textContent = String(read());
    });
  },
}));
const failed = createRawSnippet(() => ({ render: () => '<b>failed</b>' }));

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

/** Run what is due, let the reads (and the arrival's import) land, then the flush they schedule. */
async function settleReads() {
  flushSync();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
}

let mounted: ReturnType<typeof mount> | null = null;
function draw(props: Record<string, unknown>) {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const state = $state({ ...props });
  mounted = mount(Awaits, {
    target,
    props: {
      get value() {
        return state.value;
      },
      waiting,
      children,
      failed,
    },
  });
  flushSync();
  return { target, state };
}

afterEach(() => {
  if (mounted) unmount(mounted);
  mounted = null;
  seen.parts.length = 0;
  document.body.innerHTML = '';
});

describe('Awaits', () => {
  it('draws a part already in at once, with no shape and no arrival', async () => {
    const { target } = draw({ value: 'in' });
    expect(target.querySelector('.skeleton')).toBeNull();
    expect(target.textContent).toBe('in');
    await settleReads();
    expect(seen.parts).toEqual([]);
  });

  it('stands its shapes while the read is out, then hands them to the arrival still drawn', async () => {
    const read = deferred<string>();
    const { target } = draw({ value: read.promise });
    await settleReads();
    expect(target.querySelectorAll('.skeleton')).toHaveLength(1);
    expect(target.querySelector('.awaits')?.getAttribute('aria-busy')).toBe(
      'true'
    );
    read.resolve('the part');
    await settleReads();
    expect(seen.parts).toEqual([{ shapes: 1, drawn: '', late: false }]);
    expect(target.querySelector('.skeleton')).toBeNull();
    expect(target.textContent).toBe('the part');
    expect(target.querySelector('.awaits')?.getAttribute('aria-busy')).toBe(
      'false'
    );
  });

  it('draws what failed in the shapes’ place', async () => {
    const read = deferred<string>();
    const { target } = draw({ value: read.promise });
    read.reject(new Error('down'));
    await settleReads();
    expect(target.querySelector('.skeleton')).toBeNull();
    expect(target.textContent).toBe('failed');
  });

  it('waits on PENDING, a read the page makes itself, and lands its value through the arrival', async () => {
    const { target, state } = draw({ value: PENDING });
    expect(target.querySelectorAll('.skeleton')).toHaveLength(1);
    state.value = 'landed';
    flushSync();
    expect(seen.parts).toEqual([{ shapes: 1, drawn: '', late: false }]);
    expect(target.textContent).toBe('landed');
  });

  it('keeps a part drawn when a new read is in within a microtask, as {#await} does', async () => {
    const { target, state } = draw({ value: 'first' });
    const p = target.querySelector('p');
    state.value = Promise.resolve('second');
    await settleReads();
    expect(target.querySelector('.skeleton')).toBeNull();
    expect(target.querySelector('p')).toBe(p);
    expect(target.textContent).toBe('second');
    expect(seen.parts).toEqual([]);
  });

  it('shows the shapes again for a new read still out, and never draws an older read that lands late', async () => {
    const older = deferred<string>();
    const newer = deferred<string>();
    const { target, state } = draw({ value: 'first' });
    state.value = older.promise;
    await settleReads();
    expect(target.querySelectorAll('.skeleton')).toHaveLength(1);
    state.value = newer.promise;
    await settleReads();
    older.resolve('older');
    await settleReads();
    expect(target.querySelectorAll('.skeleton')).toHaveLength(1);
    newer.resolve('newer');
    await settleReads();
    expect(target.textContent).toBe('newer');
    expect(seen.parts).toHaveLength(1);
  });
});
