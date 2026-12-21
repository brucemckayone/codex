/**
 * The page's script list goes in its head, not in a `Link` header
 * (Codex-4mxee.10.19).
 *
 * WHY. SvelteKit 2 writes every JS `modulepreload` of a page that is not
 * prerendered into the response's `Link` header, and only there
 * (`runtime/server/page/render.js`: `Head.add_link_tag` returns early unless
 * prerendering). On an org page that header was 18–20 kB, about 256 entries,
 * ~14 kB after HTTP/2 header compression, sent again on every full load.
 * 14 kB is about what a new connection may send before it waits for the
 * client's reply, so on a fresh connection the page's first byte waited a
 * round trip. The same list in the head costs ~1.5 kB after the body's
 * compression. SvelteKit 3 has `output.linkHeaderPreload`; 2.x has no
 * setting, so this does it with the two resolve options it does have.
 *
 * HOW. Per request, `preload` is offered each file before the HTML is put
 * together, and answering false keeps it out of the header:
 * - `js`: kept, in the order offered, and written into the head as
 *   `<link href rel="modulepreload">`, the tag SvelteKit writes when it
 *   prerenders;
 * - `font`: kept, written as SvelteKit's prerendered font preload;
 * - `css`: dropped. The head already links every stylesheet
 *   (`add_stylesheet` writes `<link rel="stylesheet">` in every render), so
 *   its header entry only repeated it.
 * Then `transformPageChunk` writes the kept tags into the head, after the
 * charset and before the first script. SvelteKit calls it once, on the page's
 * first chunk (the whole template; a streamed page's later chunks carry only
 * the resolved promises), and only for HTML: `__data.json` and remote
 * functions never reach it.
 *
 * Nothing is held at module level: each request gets its own collector.
 * Not called in dev (`preload` is a build-time option), so it is seen only
 * on a build (`vite preview`, the worker).
 */
import type { Handle } from '@sveltejs/kit';

/** What SvelteKit offers `preload` (`@sveltejs/kit` `ResolveOptions`). */
export interface Offered {
  type: 'js' | 'css' | 'asset' | 'font';
  path: string;
}

/** An attribute value, written safely. */
const attr = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

/** The head tags for what was kept: fonts, then scripts, as SvelteKit orders its own. */
export function preloadTags(scripts: string[], fonts: string[]): string[] {
  return [
    ...fonts.map(
      (path) =>
        `<link href="${attr(path)}" rel="preload" as="font" type="font/${attr(path.slice(path.lastIndexOf('.') + 1))}" crossorigin>`
    ),
    ...scripts.map((path) => `<link href="${attr(path)}" rel="modulepreload">`),
  ];
}

/**
 * `tags` written into `html`'s head: before its first script, or at its end
 * when it has none. `html` with no head is given back as it came.
 */
export function intoHead(html: string, tags: string[]): string {
  if (tags.length === 0) return html;
  const end = html.indexOf('</head>');
  if (end === -1) return html;
  const script = html.indexOf('<script', html.indexOf('<head'));
  const at = script !== -1 && script < end ? script : end;
  return `${html.slice(0, at)}${tags.join('\n    ')}\n    ${html.slice(at)}`;
}

/** One request's collector: the two resolve options, sharing what was offered. */
export function headPreloads(): {
  preload: (offered: Offered) => boolean;
  transformPageChunk: (input: { html: string; done: boolean }) => string;
} {
  const scripts: string[] = [];
  const fonts: string[] = [];
  let written = false;
  return {
    preload({ type, path }) {
      if (type === 'js') scripts.push(path);
      else if (type === 'font') fonts.push(path);
      return false;
    },
    transformPageChunk({ html }) {
      if (written || !html.includes('</head>')) return html;
      written = true;
      return intoHead(html, preloadTags(scripts, fonts));
    },
  };
}

/**
 * The hook. It must be the FIRST handler in `sequence()`: there the
 * outermost `preload` wins (`parent_options?.preload ?? options?.preload`)
 * and an inner one is never called, so a hook ahead of this one that passed
 * `preload` would silently put the whole list back in the header. It does no
 * work before `resolve`, so it costs a terminating hook nothing.
 */
export const headPreloadsHook: Handle = ({ event, resolve }) =>
  resolve(event, headPreloads());
