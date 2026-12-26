/**
 * The share drawer, from its button on: read on the press and not before, the
 * ways there are on a phone and on a computer, and what is said when one of
 * them does not work. Its shape and its picture are seen in a browser.
 */
import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import type { Shared } from './shared';

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock('$lib/components/ui/Toast', () => ({ toast }));
const sheet = vi.hoisted(() => ({ isHere: vi.fn((url: string) => url) }));
vi.mock('../../sheet-is-here', () => ({ sheetIsHere: sheet.isHere }));
vi.mock('$app/navigation', async () =>
  (await import('$tests/utils/kit')).navigation()
);

import ShareButton from './ShareButton.svelte';

const PAGE = 'http://marrow.test/content/womb-meditation';
const FILM: Shared = {
  kind: 'video',
  title: 'Womb Meditation',
  about: 'Lie down and listen. Then stay.',
  url: `${PAGE}?from=foryou`,
  space: 'MARROW',
  picture: 'http://cdn.test/womb/lg.webp',
  share: {
    url: 'http://api.test/womb/1200x630.jpg',
    width: 1200,
    height: 630,
    alt: '',
  },
  piece: { id: 'womb', isTierGated: true, includedInTierIds: ['soul'] },
};

let shown: ReturnType<typeof mount> | null = null;
/** The window, and whether it is held in the hand. */
let phone = true;
const writeText = vi.fn<(text: string) => Promise<void>>();
const own = vi.fn<(what: unknown) => Promise<void>>();
const shared = vi.fn<() => Shared>();

beforeEach(() => {
  phone = true;
  writeText.mockReset().mockResolvedValue();
  own.mockReset().mockResolvedValue();
  shared.mockReset().mockReturnValue(FILM);
  toast.error.mockReset();
  toast.success.mockReset();
  sheet.isHere.mockClear();
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: phone && /max-width: 63.99rem|hover: none/.test(query),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value: own,
  });
  Element.prototype.scrollIntoView = () => {};
  // Over at once: a drawer that is closed has left the page.
  Element.prototype.animate = vi.fn(() => {
    const over = {
      cancel: () => {},
      onfinish: null as (() => void) | null,
      finished: Promise.resolve(),
    };
    queueMicrotask(() => over.onfinish?.());
    return over as unknown as Animation;
  });
});
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (shown) unmount(shown);
  shown = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  // Its step is taken back a moment after it: not in the middle of the next test.
  await vi.waitFor(() =>
    expect(history.state?.['sveltekit:states']?.raised ?? 0).toBe(0)
  );
});

const button = () =>
  document.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]');
const drawer = () => document.querySelector<HTMLElement>('[role="dialog"]');
const ways = () => [
  ...(drawer()?.querySelectorAll<HTMLElement>('.shr__w :is(a,button)') ?? []),
];
const way = (words: string) =>
  ways().find((one) => one.textContent?.trim() === words);
const status = () =>
  drawer()?.querySelector('[role="status"]')?.textContent?.trim();

function put() {
  shown = mount(ShareButton, {
    target: document.body,
    props: {
      shared,
      children: createRawSnippet(() => ({
        render: () => '<span>Share</span>',
      })),
    },
  });
  flushSync();
}
async function open() {
  put();
  button()?.click();
  await vi.waitFor(() => expect(ways().length).toBeGreaterThan(0), {
    // Read for the first time on a busy machine.
    timeout: 20_000,
  });
  flushSync();
}
/** Pressed, and gone nowhere: nothing leaves a test. */
function press(el: HTMLElement | undefined) {
  el?.addEventListener('click', (event) => event.preventDefault());
  el?.click();
  flushSync();
}

describe('its button', () => {
  it('is all there is until it is pressed', async () => {
    put();
    await new Promise((done) => setTimeout(done, 20));
    expect(sheet.isHere).not.toHaveBeenCalled();
    expect(shared).not.toHaveBeenCalled();
    expect(drawer()).toBeNull();
    button()?.click();
    await vi.waitFor(() => expect(drawer()).not.toBeNull(), {
      timeout: 20_000,
    });
    expect(sheet.isHere).toHaveBeenCalledOnce();
    expect(drawer()?.textContent).toContain('Share this film');
  });

  it('says so when it could not be read, and can be pressed again', async () => {
    sheet.isHere.mockImplementationOnce(() => {
      throw new Error('no line');
    });
    put();
    button()?.click();
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(drawer()).toBeNull();
    button()?.click();
    await vi.waitFor(() => expect(drawer()).not.toBeNull());
  });

  it('has the focus again once the drawer is closed', async () => {
    await open();
    drawer()?.querySelector<HTMLElement>('button[aria-label="Close"]')?.click();
    await vi.waitFor(() => expect(document.activeElement).toBe(button()));
  });
});

describe('Back', () => {
  it.each([
    ['on a phone', true],
    ['on a computer', false],
  ])('puts it away, and they are still on the page, %s', async (_, held) => {
    phone = held;
    await open();
    const steps = history.length;
    history.back();
    await vi.waitFor(() =>
      expect(button()?.getAttribute('aria-expanded')).toBe('false')
    );
    await vi.waitFor(() => expect(document.activeElement).toBe(button()));
    expect(history.length).toBe(steps);
  });
});

describe('what the other person will see', () => {
  it('its name, its first line, the space, and how they would get it', async () => {
    await open();
    const card = drawer()?.querySelector('figure');
    expect(card?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Womb Meditation Lie down and listen. MARROW'
    );
    expect(drawer()?.querySelector('.shr__n')?.textContent).toBe(
      'Anybody can open its page. The film comes with membership.'
    );
  });

  it('the picture a chat asks for, else what the page draws, else the mark', async () => {
    await open();
    const picture = () =>
      drawer()?.querySelector<HTMLImageElement>('figure img');
    const lose = () => {
      picture()?.dispatchEvent(new Event('error'));
      flushSync();
    };
    expect(picture()?.src).toBe('http://api.test/womb/1200x630.jpg');
    lose();
    expect(picture()?.src).toBe('http://cdn.test/womb/lg.webp');
    lose();
    expect(picture()?.src).toContain('mark-288');
    expect(drawer()?.querySelector('[data-mark]')).not.toBeNull();
  });

  it('with no picture for a chat, what the page draws is there at once', async () => {
    shared.mockReturnValue({ ...FILM, share: undefined });
    await open();
    expect(drawer()?.querySelector<HTMLImageElement>('figure img')?.src).toBe(
      'http://cdn.test/womb/lg.webp'
    );
  });
});

describe('the ways', () => {
  it('on a phone', async () => {
    await open();
    expect(ways().map((one) => one.textContent?.trim())).toEqual([
      'WhatsApp',
      'Messages',
      'Email',
      'Copy link',
      'More',
    ]);
    expect(drawer()?.querySelector('.shr__q')).toBeNull();
  });

  it('on a computer: no messages, no phone’s sheet, and a square code', async () => {
    phone = false;
    await open();
    expect(ways().map((one) => one.textContent?.trim())).toEqual([
      'WhatsApp',
      'Email',
      'Copy link',
    ]);
    expect(
      drawer()?.querySelector('.shr__q svg')?.getAttribute('aria-label')
    ).toBe('A square code with the same address');
  });

  it('open apart from the page, with its public address and nothing after it', async () => {
    await open();
    const whatsapp = way('WhatsApp') as HTMLAnchorElement;
    expect(whatsapp.target).toBe('_blank');
    expect(whatsapp.rel).toBe('noopener noreferrer');
    expect(new URL(whatsapp.href).searchParams.get('text')).toBe(
      `Womb Meditation, on MARROW\n${PAGE}`
    );
  });

  it('the drawer is gone when they come back from another app', async () => {
    await open();
    press(way('WhatsApp'));
    expect(drawer()).not.toBeNull();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(document.activeElement).toBe(button()));
  });

  it('when nothing opened, there is one that always works', async () => {
    await open();
    vi.useFakeTimers();
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    press(way('Email'));
    vi.advanceTimersByTime(1799);
    flushSync();
    expect(status()).toBe('');
    vi.advanceTimersByTime(1);
    flushSync();
    expect(status()).toBe('Nothing opened? Copy the link instead.');
  });
});

describe('copying the link', () => {
  it('is said on the button, and aloud', async () => {
    await open();
    press(way('Copy link'));
    await vi.waitFor(() => expect(way('Copied')).toBeTruthy());
    expect(writeText).toHaveBeenCalledWith(PAGE);
    expect(status()).toBe('Link copied.');
    expect(drawer()?.querySelector('input')).toBeNull();
  });

  it('goes the old way where the browser has no clipboard', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    });
    /** What was picked as it was copied, and whether the dialog held it. */
    let took: string | undefined;
    Object.assign(document, {
      execCommand: () => {
        const field = document.activeElement as HTMLTextAreaElement;
        took = drawer()?.contains(field) ? field.value : 'outside';
        return true;
      },
    });
    await open();
    press(way('Copy link'));
    await vi.waitFor(() => expect(way('Copied')).toBeTruthy());
    expect(took).toBe(PAGE);
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('refused, it stands there picked, to copy by hand', async () => {
    writeText.mockRejectedValue(new Error('refused'));
    Object.assign(document, { execCommand: () => false });
    await open();
    press(way('Copy link'));
    await vi.waitFor(() =>
      expect(drawer()?.querySelector('input')).toBeTruthy()
    );
    const field = drawer()?.querySelector<HTMLInputElement>('input');
    expect(field?.value).toBe(PAGE);
    expect(document.activeElement).toBe(field);
    expect([field?.selectionStart, field?.selectionEnd]).toEqual([
      0,
      PAGE.length,
    ]);
    expect(way('Copy link')).toBeTruthy();
  });
});

describe('the phone’s own sheet', () => {
  let answers: { yes: () => void; no: (why: string) => void };
  beforeEach(() => {
    own.mockImplementation(
      () =>
        new Promise((yes, no) => {
          answers = { yes, no: (why) => no(new DOMException('', why)) };
        })
    );
  });
  const wait = (ms: number) => {
    const from = performance.now();
    vi.spyOn(performance, 'now').mockReturnValue(from + ms);
  };

  it('is given the title and the address; shared, the drawer goes', async () => {
    await open();
    press(way('More'));
    expect(own).toHaveBeenCalledWith({ title: 'Womb Meditation', url: PAGE });
    wait(3000);
    answers.yes();
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Shared.')
    );
    await vi.waitFor(() => expect(document.activeElement).toBe(button()));
  });

  it('put away by them, nothing is said', async () => {
    await open();
    press(way('More'));
    wait(3000);
    answers.no('AbortError');
    await new Promise((done) => setTimeout(done, 10));
    flushSync();
    expect(status()).toBe('');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('an answer quicker than a person is none', async () => {
    await open();
    press(way('More'));
    answers.yes();
    await vi.waitFor(() =>
      expect(status()).toBe('It did not open here. Copy the link instead.')
    );
    expect(toast.success).not.toHaveBeenCalled();
  });
});
