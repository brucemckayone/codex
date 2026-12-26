import { readFileSync } from 'node:fs';
import { COOKIES } from '@codex/constants';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lookOnTheWayBack, whoIsHere } from './whose-page';

/** The look in the head of every page, as `app.html` has it. */
const inTheHead = (() => {
  const html = readFileSync('src/app.html', 'utf8');
  const after = html.slice(html.indexOf('%sveltekit.head%'));
  return /<script[^>]*>([\s\S]*?)<\/script>/.exec(after)?.[1] ?? '';
})();

let came = 'navigate';
let cookies = '';
let listens: ((event: { persisted: boolean }) => void)[] = [];
const reload = vi.fn();
const hidden = () => document.documentElement.style.display === 'none';

/** Run the look as the browser does, with what this browser holds. */
function open(madeFor: string | null) {
  document.head.innerHTML = madeFor
    ? `<meta name="codex-who" content="${madeFor}">`
    : '';
  new Function(
    'document',
    'performance',
    'location',
    'addEventListener',
    inTheHead
  )(
    {
      querySelector: (what: string) => document.querySelector(what),
      documentElement: document.documentElement,
      get cookie() {
        return cookies;
      },
    },
    { getEntriesByType: () => [{ type: came }] },
    { reload },
    (what: string, then: (event: { persisted: boolean }) => void) => {
      expect(what).toBe('pageshow');
      listens.push(then);
    }
  );
}

beforeEach(() => {
  came = 'back_forward';
  cookies = '';
  listens = [];
  reload.mockReset();
  document.documentElement.removeAttribute('style');
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a page the browser brings back', () => {
  it('looks for the cookie by its own name', () => {
    expect(COOKIES.WHO_NAME).toBe('codex-who');
    expect(inTheHead).toContain(`'${COOKIES.WHO_NAME}='`);
    expect(inTheHead).toContain(`meta[name="${COOKIES.WHO_NAME}"]`);
  });

  it.each([
    ['they are signed out', 'theme=dark'],
    ['nothing is held at all', ''],
    ['another has signed in after them', 'codex-who=priya; theme=dark'],
    ['another’s name begins with theirs', 'codex-who=sam2'],
  ])('is hidden and asked for anew when %s', (_what, held) => {
    cookies = held;
    open('sam');
    expect(hidden()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('is left as it is when it is theirs, or anybody’s', () => {
    cookies = 'theme=dark; codex-who=sam';
    open('sam');
    cookies = '';
    open(null);
    expect(hidden()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it.each([
    'navigate',
    'reload',
    'prerender',
  ])('is not looked at on a %s: it cannot go round', (how) => {
    came = how;
    open('sam');
    expect(reload).not.toHaveBeenCalled();
  });

  it('whole, out of the browser’s memory, is looked at too', () => {
    came = 'navigate';
    cookies = 'codex-who=sam';
    open('sam');
    listens[0]?.({ persisted: false });
    // Left with nothing to see at "Sign out", and it did not go through.
    document.documentElement.style.display = 'none';
    listens[0]?.({ persisted: true });
    expect(hidden()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    cookies = '';
    listens[0]?.({ persisted: false });
    expect(reload).not.toHaveBeenCalled();
    listens[0]?.({ persisted: true });
    expect(hidden()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('a page the server did not draw', () => {
  const begin = (madeFor: string | undefined) => {
    vi.stubGlobal('performance', {
      getEntriesByType: () => [{ type: came }],
    });
    vi.stubGlobal('location', { reload });
    lookOnTheWayBack(madeFor);
  };

  it('looks as it begins, by the same rule', () => {
    begin('sam');
    expect(hidden()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('but not for nobody, and not on an ordinary visit', () => {
    begin(undefined);
    came = 'navigate';
    begin('sam');
    expect(reload).not.toHaveBeenCalled();
  });
});

it('who is here, by the cookie', () => {
  expect(whoIsHere('a=b; codex-who=sam; c=d')).toBe('sam');
  expect(whoIsHere('codex-whoever=sam')).toBeNull();
  expect(whoIsHere('codex-who=')).toBeNull();
  expect(whoIsHere('')).toBeNull();
});
