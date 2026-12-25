/**
 * "Less movement": somebody's own wish, on this browser, beside what their
 * device asks for. Where it is set, nothing on the page moves by itself.
 *
 * `<html data-still>` is what everything reads: the head's script sets it
 * before the first paint (app.html), `reducedMotion()` answers yes to it, and
 * a stylesheet goes by it. It is kept as the theme is, for a year.
 */
import { browser } from '$app/environment';

const YEAR_S = 60 * 60 * 24 * 365;

const root = () => document.documentElement;

let less = $state(browser && root().hasAttribute('data-still'));

export const lessMotion = {
  get on(): boolean {
    return less;
  },
  toggle(): void {
    less = !less;
    root().toggleAttribute('data-still', less);
    // biome-ignore lint/suspicious/noDocumentCookie: read before the first paint, and CookieStore is async
    document.cookie = `motion=${less ? 'less' : ''};path=/;max-age=${less ? YEAR_S : 0};SameSite=Lax`;
  },
};
