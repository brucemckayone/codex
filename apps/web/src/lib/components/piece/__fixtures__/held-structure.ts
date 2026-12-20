/**
 * For the held pages' SOURCE tests (Codex-4mxee.10.18 step 3): a held page
 * is drawn in the real page's own classes and stylesheet, laid out from the
 * top down, so an element's place is decided by the elements it sits in and
 * the ones before it. `drift` lists each held element that does not sit at
 * the same class path, with the same elements before it, as in the real
 * page. Read with svelte's own parser.
 */
import { parse } from 'svelte/compiler';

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

export interface RealPage {
  /** The real page's own source. */
  source: string;
  /** Its components drawn in place where it uses them: name to source. */
  parts?: Record<string, string>;
  /** Components out of the flow, behind everything (a world): left out. */
  behind?: ReadonlySet<string>;
}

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
export function placesOf(
  source: string,
  parts: Record<string, string> = {},
  behind: ReadonlySet<string> = new Set()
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
          parse(parts[n.name], { modern: true }).fragment.nodes as Node[],
          arms
        );
      }
      if (n.type === 'Component' && n.name && behind.has(n.name)) return [];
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

/** Each held element that does not sit where the real page draws it, with why. */
export function drift(held: string, real: RealPage): string[] {
  const realPlaces = placesOf(real.source, real.parts, real.behind);
  return placesOf(held).flatMap(({ path, before }) => {
    const same = realPlaces.filter((r) => r.path === path);
    if (same.length === 0) return [`${path}: not in the page`];
    const matches = same.some((r) => r.before.join('|') === before.join('|'));
    return matches
      ? []
      : [
          `${path}: drawn after [${before.join(', ')}], the page after [${same[0].before.join(', ')}]`,
        ];
  });
}

/** The classes a held page draws (each element's own, from its place). */
export function classesOf(source: string): Set<string> {
  return new Set(
    placesOf(source).flatMap((p) =>
      (p.path.split(' > ').at(-1) ?? '').split('.').slice(1)
    )
  );
}

/** The last compound of a selector: what it styles. */
function lastCompound(selector: string): string {
  let depth = 0;
  let last = 0;
  for (let i = 0; i < selector.length; i++) {
    const c = selector.charAt(i);
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth === 0 && /[\s>+~]/.test(c)) last = i + 1;
  }
  return selector.slice(last);
}

/** A selector list split at its top-level commas. */
function selectorsOf(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list.charAt(i);
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth === 0 && c === ',') {
      out.push(list.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(list.slice(from).trim());
  return out;
}

/**
 * Selectors in a stylesheet that style an element of one of these classes
 * (a class in their last compound, `:is()` included): what a held page draws
 * must be styled by the frame partial it shares with the real page, never by
 * a rule only the real page loads (step 7).
 */
export function rulesStyling(
  css: string,
  classes: ReadonlySet<string>
): string[] {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const found: string[] = [];
  // a selector starts at its first non-space character: an at-rule's own `{` is not one's
  for (const m of code.matchAll(/(?:^|[{};])\s*([^{};@\s][^{};]*)\{/g)) {
    for (const selector of selectorsOf(m[1] ?? '')) {
      const named: string[] = lastCompound(selector).match(/\.[\w-]+/g) ?? [];
      if (named.some((c) => classes.has(c.slice(1)))) found.push(selector);
    }
  }
  return found;
}
