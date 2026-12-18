// @vitest-environment node
/**
 * The held inside is drawn where the inside draws itself (Codex-4mxee.10.18
 * step 3), so when the inside is drawn under it nothing moves. Both are laid
 * out by one stylesheet (`inside.css`), from the top down: an element's place
 * is decided by the elements it sits in and the ones before it. So every
 * element the held frame draws must sit at the same class path as in the
 * real inside (PortalInside, through InsideSide and InsideHome), with the
 * same elements before it. A SOURCE test, read with svelte's own parser; the
 * planted cases below show it fails on a drift.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'svelte/compiler';
import { describe, expect, it } from 'vitest';

type Node = {
  type: string;
  name?: string;
  attributes?: { type: string; name?: string; value?: unknown }[];
  fragment?: { nodes: Node[] };
  consequent?: { nodes: Node[] } | null;
  alternate?: { nodes: Node[] } | null;
  body?: { nodes: Node[] };
  fallback?: { nodes: Node[] } | null;
};

const read = (file: string) =>
  readFileSync(join(import.meta.dirname, file), 'utf8');

/** The real inside's components, drawn in place where PortalInside uses them. */
const REAL_PARTS: Record<string, string> = {
  InsideSide: 'InsideSide.svelte',
  InsideHome: 'InsideHome.svelte',
};
/** Out of the flow, behind everything: the world (absolutely placed, drawn once read). */
const BEHIND = new Set(['InsideWorld']);

/** An element's signature: its tag and static classes, or a component's name. */
function sig(node: Node): string {
  if (node.type === 'Component') return `<${node.name}>`;
  const cls = node.attributes?.find(
    (a) => a.type === 'Attribute' && a.name === 'class'
  )?.value;
  const words = Array.isArray(cls)
    ? cls
        .filter((p): p is { type: 'Text'; data: string } => p?.type === 'Text')
        .flatMap((p) => p.data.split(/\s+/))
        .filter(Boolean)
    : [];
  return [node.name, ...words].join('.');
}

type Placed = { path: string; before: string[] };
/** An element among its siblings, with the {#if} arms it is drawn in (`<block>:<arm>`). */
type Kid = { node: Node; arms: string[] };

// Two siblings in the two arms of one {#if} are never drawn together.
const apart = (a: string[], b: string[]) =>
  a.some((x) => b.some((y) => x.split(':')[0] === y.split(':')[0] && x !== y));

/** Every element and its place: `a > b > c`, and the elements that may be drawn before it. */
function placesOf(
  source: string,
  parts: Record<string, string> = {}
): Placed[] {
  const out: Placed[] = [];
  let blocks = 0;
  // A fragment's children as drawn, through {#if}, {#each} and {#key}; a real part drawn in place.
  const children = (nodes: Node[], arms: string[]): Kid[] =>
    nodes.flatMap((n): Kid[] => {
      if (n.type === 'IfBlock') {
        const id = blocks++;
        return [
          ...children(n.consequent?.nodes ?? [], [...arms, `${id}:then`]),
          ...children(n.alternate?.nodes ?? [], [...arms, `${id}:else`]),
        ];
      }
      if (n.type === 'EachBlock') return children(n.body?.nodes ?? [], arms);
      if (n.type === 'KeyBlock') return children(n.fragment?.nodes ?? [], arms);
      if (n.type === 'Component' && n.name && parts[n.name]) {
        return children(
          parse(read(parts[n.name]), { modern: true }).fragment.nodes as Node[],
          arms
        );
      }
      if (n.type === 'Component' && n.name && BEHIND.has(n.name)) return [];
      return n.type === 'RegularElement' || n.type === 'Component'
        ? [{ node: n, arms }]
        : [];
    });
  const walk = (nodes: Node[], path: string) => {
    const kids = children(nodes, []);
    kids.forEach(({ node, arms }, i) => {
      const here = path ? `${path} > ${sig(node)}` : sig(node);
      const before = kids.slice(0, i).filter((k) => !apart(k.arms, arms));
      out.push({ path: here, before: before.map((k) => sig(k.node)) });
      if (node.type === 'RegularElement')
        walk(node.fragment?.nodes ?? [], here);
    });
  };
  walk(parse(source, { modern: true }).fragment.nodes as Node[], '');
  return out;
}

/** Each held element that does not sit where the real inside draws it, with why. */
function drift(held: string, real: string): string[] {
  const realPlaces = placesOf(real, REAL_PARTS);
  return placesOf(held).flatMap(({ path, before }) => {
    const same = realPlaces.filter((r) => r.path === path);
    if (same.length === 0) return [`${path}: not in the inside`];
    const matches = same.some((r) => r.before.join('|') === before.join('|'));
    return matches
      ? []
      : [
          `${path}: drawn after [${before.join(', ')}], the inside after [${same[0].before.join(', ')}]`,
        ];
  });
}

const HELD = read('InsideHeld.svelte');
const REAL = read('PortalInside.svelte');

describe('InsideHeld', () => {
  it('draws each thing where the inside draws it', () => {
    expect(drift(HELD, REAL)).toEqual([]);
  });

  it('draws the frame, the name and how far: in the top bar, the side and the home’s head', () => {
    const paths = placesOf(HELD).map((p) => p.path);
    for (const end of [
      'span.ins-where__name',
      'b.ins-home__title',
      'span.ins-home__prog',
      'h1.ins-title',
      'a.ins-back',
    ]) {
      expect(
        paths.some((p) => p.endsWith(end)),
        end
      ).toBe(true);
    }
  });

  it('is laid out by the inside’s own stylesheet, on its dark ground', () => {
    expect(HELD).toMatch(/import '\.\/inside\.css';/);
    expect(HELD).toMatch(/<section class="ins" data-theme="dark"/);
    expect(HELD).toMatch(/<div class="ins-in" data-org-brand>/);
  });

  it('fails on a drift (planted): a class renamed, or an element before it left out', () => {
    expect(
      drift(HELD.replace('ins-home__title', 'ins-home__name'), REAL)
    ).not.toEqual([]);
    const noHead = HELD.replace(
      /<div class="ins-side__head">[\s\S]*?<\/div>\n/,
      ''
    );
    expect(noHead).not.toBe(HELD);
    expect(drift(noHead, REAL)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('a.ins-home: drawn after []'),
      ])
    );
  });
});
