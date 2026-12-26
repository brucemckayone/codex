/**
 * Where they are once they have joined: at the top of the page it became, or
 * where they were on one that stayed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const joining = vi.hoisted(() => ({
  joinSpace: vi.fn<() => Promise<boolean>>(),
}));
vi.mock('$lib/piece/join', () => joining);
vi.mock('$lib/components/ui/Toast', () => ({ toast: { error: vi.fn() } }));

import Join from './Join.svelte';

let shown: ReturnType<typeof mount> | null = null;
let main: HTMLElement;
const scrolled = vi.fn();
let tests = 0;
/** What stands on the page. */
const stands = (name: string) => {
  main.innerHTML = `<div class="${name}"><h1>${name}</h1></div>`;
};
/** The observer tells in a turn of its own. */
const settles = () => new Promise((done) => setTimeout(done, 0));

let answers: (joined: boolean) => void = () => {};
async function press(onpress?: () => void) {
  shown = mount(Join, {
    target: document.body,
    props: { orgId: 'org', signedIn: true, href: '/register', onpress },
  });
  flushSync();
  document.querySelector<HTMLButtonElement>('button')?.click();
  await settles();
}

beforeEach(() => {
  joining.joinSpace.mockImplementation(
    () =>
      new Promise((done) => {
        answers = done;
      })
  );
  vi.stubGlobal('scrollTo', scrolled);
  scrolled.mockClear();
  main = document.createElement('main');
  main.id = 'main-content';
  document.body.appendChild(main);
});
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  // One that still waits lets go once the address is another one.
  history.replaceState(null, '', `/after-${++tests}`);
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('after joining', () => {
  it('the page that became another one is shown from its top, with the focus in it', async () => {
    stands('dr-page fp');
    await press();
    expect(scrolled).not.toHaveBeenCalled();
    stands('dr-page dr-foryou');
    await settles();
    expect(scrolled).toHaveBeenCalledExactlyOnceWith({
      top: 0,
      behavior: 'instant',
    });
    expect(document.activeElement).toBe(main);
  });

  it('a visitor’s Explore and the one inside are two pages at one address', async () => {
    stands('dr-page dr-explore xv');
    await press();
    stands('dr-page dr-explore');
    await settles();
    expect(scrolled).toHaveBeenCalledOnce();
  });

  it('on a piece they stay where they are, however it is drawn again', async () => {
    stands('dr-page');
    await press();
    stands('dr-page dr-page--open');
    await settles();
    answers(true);
    await settles();
    expect(scrolled).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(main);
  });

  it('when it did not get through, nothing after it moves them', async () => {
    stands('dr-page fp');
    await press();
    answers(false);
    await settles();
    stands('dr-page dr-foryou');
    await settles();
    expect(scrolled).not.toHaveBeenCalled();
  });

  it('the Menu goes Back as it shuts, and that does not put them down the page again', async () => {
    stands('dr-page fp');
    const shut = vi.fn();
    await press(shut);
    stands('dr-page dr-foryou');
    await settles();
    answers(true);
    await settles();
    expect(shut).toHaveBeenCalledOnce();
    expect(scrolled).toHaveBeenCalledOnce();
    // Kit puts back where the page was, and then this.
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(scrolled).toHaveBeenCalledTimes(2);
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(scrolled).toHaveBeenCalledTimes(2);
  });

  it('on a piece the Menu’s Back leaves them where they were', async () => {
    stands('dr-page');
    await press(() => {});
    answers(true);
    await settles();
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(scrolled).not.toHaveBeenCalled();
  });
});
