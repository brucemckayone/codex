import { describe, expect, it } from 'vitest';
import { safeReturnPath } from '../return-path';

/** Where a browser on this address would end up if it were sent there. */
const goesTo = (path: string) =>
  new URL(path, 'https://space.example.com/login').host;

describe('safeReturnPath: pages of this address', () => {
  it.each([
    '/',
    '/library',
    '/content/copal-and-smoke',
    '/pricing?tierId=7f1c&billingInterval=year',
    '/explore?category=healing&q=bone+deep#more',
    '/journeys/bone-deep/dashboard?at=home',
    '/content/a?from=//elsewhere.example',
    '/content/100%25-real',
    '/login-help',
  ])('goes to %s', (path) => {
    expect(safeReturnPath(path)).toBe(path);
    expect(goesTo(path)).toBe('space.example.com');
  });

  it('hands back the path as a browser tidies it', () => {
    expect(safeReturnPath('/content/../library')).toBe('/library');
    expect(safeReturnPath('/a b')).toBe('/a%20b');
  });
});

describe('safeReturnPath: anything else is null', () => {
  it.each([
    ['another site', 'https://elsewhere.example/x'],
    ['a site with no scheme', '//elsewhere.example/x'],
    ['three slashes', '///elsewhere.example'],
    ['a backslash for a slash', '/\\elsewhere.example/x'],
    ['two backslashes', '\\\\elsewhere.example'],
    ['a backslash further in', '/a\\..\\..\\\\elsewhere.example'],
    ['a tab between slashes', '/\t/elsewhere.example/x'],
    ['a line break between slashes', '/\n/elsewhere.example'],
    ['a carriage return between slashes', '/\r/elsewhere.example'],
    ['a null character', '/\u0000/elsewhere.example'],
    ['a dot that tidies to two slashes', '/.//elsewhere.example'],
    ['two dots that tidy to two slashes', '/..//elsewhere.example'],
    ['a coded dot that tidies to two slashes', '/%2e//elsewhere.example'],
    ['a folder that tidies to two slashes', '/a/..//elsewhere.example'],
    ['a script', 'javascript:alert(1)'],
    ['a space before the slash', ' /library'],
    ['no slash', 'library'],
    ['nothing', ''],
    ['a very long one', `/${'a'.repeat(1000)}`],
  ])('%s', (_name, value) => {
    expect(safeReturnPath(value)).toBeNull();
  });

  it.each([null, undefined, 7, {}, ['/library']])('%j', (value) => {
    expect(safeReturnPath(value)).toBeNull();
  });

  it.each([
    '/login',
    '/login/',
    '/login?redirect=%2Flogin',
    '/register',
    '/verify-email?token=x',
    '/forgot-password',
    '/reset-password#x',
    '/a/../login',
  ])('a sign in page: %s', (value) => {
    expect(safeReturnPath(value)).toBeNull();
  });

  it('is never fooled by a mix of what a browser drops or tidies', () => {
    const bits = ['/', '\\', '.', '..', '\t', '\n', '%2e', '%2f', 'a', '@'];
    let letThrough = 0;
    for (const a of bits)
      for (const b of bits)
        for (const c of bits)
          for (const d of bits) {
            const value = `/${a}${b}${c}${d}elsewhere.example`;
            const path = safeReturnPath(value);
            if (path === null) continue;
            letThrough += 1;
            // Used once, and used again from where it landed.
            expect(goesTo(path), JSON.stringify(value)).toBe(
              'space.example.com'
            );
            const landed = new URL(path, 'https://space.example.com');
            expect(goesTo(landed.pathname), JSON.stringify(value)).toBe(
              'space.example.com'
            );
          }
    expect(letThrough).toBeGreaterThan(100);
  });
});
