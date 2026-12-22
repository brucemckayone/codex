/**
 * The script list in the head, not the Link header (Codex-4mxee.10.19):
 * offered files in, head tags out, and `preload` refusing every file so
 * SvelteKit writes no Link entry. The sequence position is pinned in
 * hooks.server.test.ts; the built page's header size in
 * e2e/org/link-header.spec.ts.
 */
import { describe, expect, it } from 'vitest';
import { headPreloads, intoHead, preloadTags } from './head-preloads';

const PAGE = [
  '<!doctype html>',
  '<html lang="en">',
  '  <head>',
  '    <meta charset="utf-8" />',
  '    <script nonce="n">theme()</script>',
  '    <title>x</title>',
  '    <link href="/_app/immutable/assets/0.css" rel="stylesheet">',
  '  </head>',
  '  <body><script type="module">start()</script></body>',
  '</html>',
].join('\n');

const offer = (c: ReturnType<typeof headPreloads>, files: [string, string][]) =>
  files.map(([type, path]) => c.preload({ type: type as 'js', path }));

describe('headPreloads', () => {
  it('refuses every file, so SvelteKit writes no Link entry at all', () => {
    const c = headPreloads();
    expect(
      offer(c, [
        ['css', '/a.css'],
        ['font', '/f.woff2'],
        ['js', '/a.js'],
        ['asset', '/x.png'],
      ])
    ).toEqual([false, false, false, false]);
  });

  it('writes the scripts in the order offered, after the charset and before the first script', () => {
    const c = headPreloads();
    offer(c, [
      ['js', '/_app/immutable/entry/start.js'],
      ['js', '/_app/immutable/entry/app.js'],
      ['js', '/_app/immutable/chunks/c.js'],
    ]);
    const html = c.transformPageChunk({ html: PAGE, done: true });
    const head = html.slice(0, html.indexOf('</head>'));
    const hrefs = [
      ...head.matchAll(/<link href="([^"]+)" rel="modulepreload">/g),
    ].map((m) => m[1]);
    expect(hrefs).toEqual([
      '/_app/immutable/entry/start.js',
      '/_app/immutable/entry/app.js',
      '/_app/immutable/chunks/c.js',
    ]);
    const first = head.indexOf('rel="modulepreload"');
    expect(first).toBeGreaterThan(head.indexOf('<meta charset'));
    expect(first).toBeLessThan(head.indexOf('<script'));
    // Nothing else moved: the page is the same with the tags taken out.
    expect(
      html.replace(/<link href="[^"]+" rel="modulepreload">\n {4}/g, '')
    ).toBe(PAGE);
  });

  it("writes a font as SvelteKit's prerendered preload, with its type and crossorigin", () => {
    const c = headPreloads();
    offer(c, [
      ['font', '/_app/immutable/assets/serif.woff2'],
      ['js', '/s.js'],
    ]);
    const html = c.transformPageChunk({ html: PAGE, done: true });
    expect(html).toContain(
      '<link href="/_app/immutable/assets/serif.woff2" rel="preload" as="font" type="font/woff2" crossorigin>'
    );
    expect(html.indexOf('serif.woff2')).toBeLessThan(html.indexOf('/s.js'));
  });

  it('adds nothing for a stylesheet: the head links it already', () => {
    const c = headPreloads();
    offer(c, [['css', '/_app/immutable/assets/0.css']]);
    expect(c.transformPageChunk({ html: PAGE, done: true })).toBe(PAGE);
  });

  it('writes once: a later chunk is left as it came', () => {
    const c = headPreloads();
    offer(c, [['js', '/a.js']]);
    const first = c.transformPageChunk({ html: PAGE, done: false });
    expect(first).toContain('/a.js');
    expect(c.transformPageChunk({ html: PAGE, done: true })).toBe(PAGE);
  });

  it('each request has its own collector', () => {
    const a = headPreloads();
    const b = headPreloads();
    offer(a, [['js', '/only-a.js']]);
    expect(b.transformPageChunk({ html: PAGE, done: true })).toBe(PAGE);
    expect(a.transformPageChunk({ html: PAGE, done: true })).toContain(
      '/only-a.js'
    );
  });
});

describe('intoHead', () => {
  it('goes before </head> when the head has no script', () => {
    const page =
      '<html><head><meta charset="utf-8"></head><body><script></script></body></html>';
    expect(intoHead(page, ['<link x>'])).toBe(
      '<html><head><meta charset="utf-8"><link x>\n    </head><body><script></script></body></html>'
    );
  });

  it('leaves a chunk with no head, or no tags, as it came', () => {
    expect(intoHead('<p>streamed</p>', ['<link x>'])).toBe('<p>streamed</p>');
    expect(intoHead(PAGE, [])).toBe(PAGE);
  });
});

describe('preloadTags', () => {
  it('writes an href safely', () => {
    expect(preloadTags(['/a.js?x=1&y="2"'], [])).toEqual([
      '<link href="/a.js?x=1&amp;y=&quot;2&quot;" rel="modulepreload">',
    ]);
  });
});
