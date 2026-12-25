import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8');

/** The head's script, as the browser runs it, over this cookie. */
function headOver(cookie: string): Set<string> {
  const script = [
    ...read('../../app.html').matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
  ]
    .map(([, body]) => body)
    .find((body) => body?.includes('data-theme'));
  const set = new Set<string>();
  const html = {
    setAttribute: (name: string) => set.add(name),
    classList: { add: () => {} },
  };
  new Function('document', 'localStorage', 'window', script ?? 'throw 0')(
    { cookie, documentElement: html },
    { getItem: () => 'light' },
    { matchMedia: () => ({ matches: false }) }
  );
  return set;
}

describe('less movement, once it was asked for', () => {
  it('is known before the first paint, and only where it was', () => {
    expect(headOver('theme=dark; motion=less').has('data-still')).toBe(true);
    expect(headOver('motion=less').has('data-still')).toBe(true);
    expect(headOver('theme=dark').has('data-still')).toBe(false);
    expect(headOver('emotion=less').has('data-still')).toBe(false);
  });

  it('ends every move of the look at once, and what comes before and after too', () => {
    const rule = read('../look/drawn/styles/ink.css').match(
      /:root\[data-still\] \*,:root\[data-still\] \*::before,:root\[data-still\] \*::after\{([^}]*)\}/
    )?.[1];
    expect(rule).toContain('animation-duration:var(--at-once)!important');
    expect(rule).toContain('transition-duration:var(--at-once)!important');
  });
});
