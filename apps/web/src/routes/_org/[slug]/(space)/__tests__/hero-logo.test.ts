import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HERO_LAYOUTS } from '@codex/validation';
import { type AST, parse, parseCss } from 'svelte/compiler';
import { describe, expect, test } from 'vitest';
import {
  BRAND_PREFIX_KEYS,
  tokenOverrideStyle,
} from '$lib/brand-editor/css-injection';
import {
  type CssRule,
  componentRules,
  cssRules,
  sourceTexts,
} from '$lib/page-builder/kit/blocks/testing';

/**
 * The org home hero logo keeps its own shape, and the logo-hero layout sizes
 * it as one centred column (Codex-1g5lh.6).
 *
 * The logo is sized by height (`--_logo-base` × the Scale dial) and the
 * reset caps its width at 100%, so a wide logo at a high Scale got a box
 * narrower than its proportions and was stretched into it: in logo-hero on a
 * phone a 3:1 logo drew at 1.4:1 at Scale 2. logo-hero's base read an
 * undefined `--space-48`, so on desktop it was a fixed 26px, and once
 * defined, Scale 4 made it 768px tall, off the first screen. Measured in a
 * browser at 1440×900 and 390×844; this pins the CSS that measurement
 * depends on.
 *
 * Which rules reach the logo is decided by real selector matching against
 * the document, not by reading selector text. The org layout's markup is
 * built into it as a static DOM, every branch and every conditional class at
 * once, with the page's markup at its `{@render children()}` and each
 * rendered snippet inlined where it renders. Each rule of the page and the
 * layout, `:global()` unwrapped, is matched under every hero layout, and
 * whatever a static DOM cannot decide counts as met: every pseudo-class but
 * `:is`, `:where` and `:root` (states, position, `:dir`, `:lang`, `:target`,
 * `:checked`, and `:has()`, since a component renders what it looks for),
 * `:not()` unless it tests only the hero layout, `+` adjacency, and every
 * attribute but the hero layout (the layout's `data-hero-hide-*` flags,
 * `data-theme`). The check may over-match; it must never under-match.
 *
 * A rule that can reach the image may set its size and shape only to the
 * dial's height, `width: auto`, `object-fit: contain` and the one cap, in
 * its own declarations and in the frames of any animation it runs (the
 * page's, the layout's or a global sheet's); paint (filters, radius,
 * transitions) is free. Nothing on the image or around it may redefine or
 * register what that height reads, or scale what it sits in, and nothing
 * between the image and the org layout (which carries the brand's inputs)
 * may set an inline style. Markup the builder cannot read fails where a
 * selector reaches the image or the title through it, and markup that can
 * write global CSS (`<style>`, `{@html}`, a tag from script) fails anywhere.
 * Not modelled: the root layout's markup, global sheets' rules (the reset's
 * `img` rule among them), a pseudo-element (its box is never the image's),
 * what a component renders, script that reaches the DOM by itself (a query,
 * an event handler, `CSS.registerProperty`), a stylesheet `<link>` (the
 * layout's one loads Google Fonts' faces) and a `var()` that holds a whole
 * animation layer; a rule that needs one of them is not checked.
 */

// Today's landing, which a visitor gets at the org's address; `+page.svelte`
// only picks between it and For you (Codex-4mxee.5.1).
const PAGE = join(import.meta.dirname, '..', 'OrgLanding.svelte');
const LAYOUT = join(import.meta.dirname, '..', '..', '+layout.svelte');
// The layout's own rules reach the page through `.org-layout` and `.org-main`.
const rules = [
  ...componentRules(PAGE, { nested: true }),
  ...componentRules(LAYOUT, { nested: true }),
];

const HEIGHT = 'calc(var(--_logo-base) * var(--brand-hero-logo-scale, 1))';
const LOGO_HERO_RULE = ':global([data-hero-layout="logo-hero"]) .hero__logo';
/** The properties that can size, stretch or move the image's box. */
const SHAPE =
  /^(?:-webkit-)?(?:all|(?:min-|max-)?(?:width|height|inline-size|block-size)|aspect-ratio|object-fit|transform|translate|rotate|scale|zoom|inset(?:-[a-z-]+)?|top|right|bottom|left|margin(?:-[a-z-]+)?|flex(?:-basis|-grow|-shrink)?|(?:align|justify|place)-self)$/;
/** What the image's height reads: the dial, the spacing scale, the density. */
const DIAL_INPUTS =
  /^--(?:brand-hero-logo-scale|space-[\w-]+|brand-density(?:-scale)?)$/;
/** The height's inputs the org layout carries for the brand. */
const BRAND_INPUTS = new Set(['--brand-density', '--brand-hero-logo-scale']);
/** What scales an element and everything drawn inside it. */
const SCALES = /^(?:-webkit-)?(?:scale|zoom|transform|translate|rotate)$/;
const KEYFRAMES_AT = /^@(?:-webkit-)?keyframes (?:-global-)?(.+)$/i;
/** A flattened math function: it makes a number, a length or an angle. */
const MATH = '(?:calc|min|max|clamp|round|abs|sign|mod|rem)#';
/** The functions an animation's timings are written with; any other may hold its name. */
const TIMING_FN = new RegExp(
  `^(?:${MATH}|(?:cubic-bezier|steps|linear)#)$`,
  'i'
);
/** A flattened value's substitutions (`var()`, `if()`, a custom function): they may hold anything. */
const SUBSTITUTED = /(?:^|[^\w-])(?:var|env|attr|if|--[\w-]+)#/i;
/** One flattened substitution. */
const SUBSTITUTION = /^(?:var|env|attr|if|--[\w-]+)#$/i;
/** An angle, or a math function that can make one. */
const ANGLE = new RegExp(`^(?:[-+]?[\\d.]+(?:deg|g?rad|turn)|${MATH})$`, 'i');
/** A number, exponent and all. */
const NUMBER = '[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?';
/** The axis of a turn in the plane: unwritten, `z`, or `0 0 n`. */
const PLANE_AXIS = new RegExp(`^(?:z|0 0 (?:${NUMBER}|${MATH}))?$`, 'i');
/** A number with a unit: never part of an axis. */
const DIMENSION = /^[-+]?[\d.]+[a-z%]+$/i;
/** The animation shorthand's words that are not a keyframes name. */
const ANIMATION_WORDS = new Set([
  'none',
  'normal',
  'reverse',
  'alternate',
  'alternate-reverse',
  'forwards',
  'backwards',
  'both',
  'running',
  'paused',
  'infinite',
  'linear',
  'ease',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'step-start',
  'step-end',
  'initial',
  'inherit',
  'unset',
  'revert',
]);
const MATCHABLE_AT =
  /^@(?:media|container|supports|layer|starting-style)(?: |$)/i;
/**
 * The pseudo-classes a static DOM decides: every other one counts as met.
 * `:has()` is not among them: a component renders descendants this DOM
 * never holds.
 */
const DECIDED = new Set(['is', 'where', 'root']);
/** Pseudo-elements, the single-colon spellings too: a box of their own. */
const PSEUDO_ELEMENT = /::|:(?:before|after|first-line|first-letter)(?![\w-])/i;
const LAYOUT_ATTRIBUTE = /\[\s*data-hero-layout(?![\w-])[^\]]*\]/g;

/** A selector list's members, split on top-level commas only, quotes skipped. */
function members(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let current = '';
  for (const char of list) {
    if (quote) {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    else if (char === ',' && depth === 0) {
      out.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  return [...out, current.trim()];
}

/** A nested selector inside its parent: `&` is `:is(parent)`, or it descends. */
const nest = (outer: string, inner: string) =>
  inner.includes('&')
    ? inner.replaceAll('&', `:is(${outer})`)
    : `${outer} ${inner}`;

/** The index just past the `)` that closes the `(` at `open`, quotes skipped. */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const char = text[i];
    if (char === '"' || char === "'") {
      const end = text.indexOf(char, i + 1);
      if (end < 0) break;
      i = end;
      continue;
    }
    if (char === '(') depth++;
    if (char === ')') depth--;
    if (depth === 0) return i + 1;
  }
  throw new Error(`unbalanced parentheses in "${text}"`);
}

/** Each `:name(…)` in a selector, replaced by what `swap` makes of its argument. */
function swapCalls(
  selector: string,
  name: string,
  swap: (argument: string) => string
): string {
  const head = `:${name}(`;
  let out = '';
  let i = 0;
  while (i < selector.length) {
    if (!selector.startsWith(head, i)) {
      out += selector[i];
      i++;
      continue;
    }
    const end = closing(selector, i + head.length - 1);
    out += swap(selector.slice(i + head.length, end - 1));
    i = end;
  }
  return out;
}

/** A value with every parenthesised argument, however nested, as `#`. */
function flatten(value: string): string {
  let flat = value;
  for (let last = ''; last !== flat; ) {
    last = flat;
    flat = flat.replace(/\([^()]*\)/g, '#');
  }
  return flat;
}

/**
 * A value that leaves an element's scale alone: a move in the plane (the
 * hero's entrances). A move in depth draws larger under a `perspective`.
 */
function unscaled(property: string, value: string): boolean {
  const flat = flatten(inPlane(withoutImportant(value))).trim();
  if (property === 'rotate') return turnsInPlane(flat);
  // A substitution may hold a third, depth, value, or a scale.
  if (SUBSTITUTED.test(flat)) return false;
  if (property === 'translate') return flat.split(/\s+/).length <= 2;
  return /^(?:1|none|initial|unset|(?:(?:translate[xy]?|rotatez?)#\s*)+)$/i.test(
    flat
  );
}

/**
 * Whether a flattened `rotate` turns in the plane, which keeps the shape;
 * about any other axis it squashes. The angle is the first word or the last,
 * so each end that can be one is read as it, and every reading a browser
 * could make must leave the plane's axis. A reading whose rest cannot be an
 * axis at all (a unit in it, or a word count but 0, 1 or 3) is not one. Once
 * that axis is written out, a substitution can only be the angle; alone, it
 * may hold any axis.
 */
function turnsInPlane(flat: string): boolean {
  if (/^(?:none|initial|unset)$/i.test(flat)) return true;
  const parts = flat.split(/\s+/);
  const readings = [...new Set([0, parts.length - 1])].flatMap((at) => {
    const angle = parts[at] ?? '';
    const rest = parts.filter((_, i) => i !== at);
    if (
      ![0, 1, 3].includes(rest.length) ||
      rest.some((word) => DIMENSION.test(word))
    )
      return [];
    const isAngle =
      ANGLE.test(angle) || (SUBSTITUTION.test(angle) && rest.length > 0);
    return isAngle ? [rest.join(' ')] : [];
  });
  return readings.length > 0 && readings.every((axis) => PLANE_AXIS.test(axis));
}

/** A value without a trailing `!important`. */
const withoutImportant = (value: string) =>
  value.replace(/\s*!\s*important\s*$/i, '');

/** Each `name(…)` in a value as `swap` rewrites its arguments, up to the first it cannot. */
function rewriteCalls(
  value: string,
  name: string,
  swap: (args: string[]) => string | null
): string {
  let out = value;
  const head = new RegExp(`${name}\\(`, 'i');
  for (let match = head.exec(out); match; match = head.exec(out)) {
    const open = match.index + match[0].length - 1;
    const end = closing(out, open);
    const swapped = swap(members(out.slice(open + 1, end - 1)));
    if (swapped === null) break;
    out = `${out.slice(0, match.index)}${swapped}${out.slice(end)}`;
  }
  return out;
}

/**
 * `translateZ(0)`, `translate3d(x, y, 0)` and `rotate3d(0, 0, n, θ)` as the
 * moves in the plane they are.
 */
function inPlane(value: string): string {
  const moved = rewriteCalls(
    value.replace(/translateZ\(\s*0(?:px)?\s*\)/gi, 'translate(0)'),
    'translate3d',
    ([x, y, z, ...rest]) =>
      rest.length === 0 && z !== undefined && /^0(?:px)?$/.test(z)
        ? `translate(${x}, ${y})`
        : null
  );
  return rewriteCalls(moved, 'rotate3d', ([x, y, z, angle, ...rest]) =>
    rest.length === 0 &&
    angle !== undefined &&
    x === '0' &&
    y === '0' &&
    z !== undefined &&
    /^[-+]?[\d.]+$/.test(z) &&
    Number(z) !== 0
      ? `rotate(${angle})`
      : null
  );
}

const MET = ':is(*)';
const testsOnlyTheLayout = (argument: string) =>
  argument.replace(LAYOUT_ATTRIBUTE, '').replace(/[\s,]/g, '') === '';

/**
 * A selector as it can match the static DOM: `:global()` unwrapped (what
 * Svelte compiles it to), and every condition that DOM cannot decide met.
 */
function undecided(selector: string): string {
  let out = swapCalls(selector, 'global', (inner) => inner)
    .replace(/:global(?!\()/g, '')
    .trim();
  out = swapCalls(out, 'not', (inner) =>
    testsOnlyTheLayout(inner) ? `:not(${inner})` : MET
  ).replace(/\[[^\]]*\]/g, (attribute) =>
    /^\[\s*data-hero-layout(?![\w-])/.test(attribute) ? attribute : MET
  );
  // States, position, direction, language, targets, form states: none of
  // them is in the markup.
  const called = new Set(
    [...out.matchAll(/:([a-z-]+)\(/gi)].map((match) => match[1])
  );
  for (const name of called)
    if (name !== 'not' && !DECIDED.has(name.toLowerCase()))
      out = swapCalls(out, name, () => MET);
  return (
    out
      .replace(/:([a-z-]+)(?![\w(-])/gi, (pseudo, name: string) =>
        DECIDED.has(name.toLowerCase()) ? pseudo : MET
      )
      .replace(/\s*\+\s*/g, ' ~ ')
      .trim() || '*'
  );
}

/**
 * The selectors a rule matches with: parents resolved, and each read by
 * `undecided`. A pseudo-element styles a box of its own, never the image's.
 */
function selectorsOf(rule: CssRule): string[] {
  const [first, ...rest] = [...rule.parents, rule.selector];
  let full = members(first);
  for (const list of rest)
    full = full.flatMap((outer) => members(list).map((i) => nest(outer, i)));
  return full.filter((s) => !PSEUDO_ELEMENT.test(s)).map(undecided);
}

type Loose = {
  type?: unknown;
  value?: unknown;
  computed?: unknown;
  key?: { type?: unknown; name?: unknown } | null;
};

/** The classes one expression node can add: a string, a template's text, an object key. */
function classesIn(node: Loose): string[] {
  const words = (text: unknown) =>
    typeof text === 'string' ? text.split(/\s+/) : [];
  if (node.type === 'Literal') return words(node.value);
  if (
    node.type === 'TemplateElement' &&
    typeof node.value === 'object' &&
    node.value !== null &&
    'cooked' in node.value
  )
    return words(node.value.cooked);
  if (
    node.type === 'Property' &&
    !node.computed &&
    node.key?.type === 'Identifier'
  )
    return words(node.key.name);
  return [];
}

/** Every class a class={…} can add. */
function literals(node: unknown): string[] {
  if (typeof node !== 'object' || node === null) return [];
  if (Array.isArray(node)) return node.flatMap(literals);
  return [...classesIn(node), ...Object.values(node).flatMap(literals)];
}

type MarkupNode = { type: string; start?: number };

/** Every node of parsed markup at any depth, its expressions' nodes too. */
function nodesOf(root: unknown): MarkupNode[] {
  if (typeof root !== 'object' || root === null) return [];
  if (Array.isArray(root)) return root.flatMap(nodesOf);
  const own =
    'type' in root && typeof root.type === 'string' ? [root as MarkupNode] : [];
  return [
    ...own,
    ...Object.entries(root).flatMap(([key, value]) =>
      key === 'metadata' ? [] : nodesOf(value)
    ),
  ];
}

/** The snippets a file renders with `{@render name()}`, by name. */
function renderedSnippets(
  fragment: AST.Fragment
): Map<string, ReadonlyArray<unknown>> {
  const nodes = nodesOf(fragment.nodes);
  const rendered = new Set(
    nodes.flatMap((node) =>
      node.type === 'RenderTag' ? [calleeOf(node as AST.RenderTag)] : []
    )
  );
  return new Map(
    nodes.flatMap((node) => {
      if (node.type !== 'SnippetBlock') return [];
      const block = node as AST.SnippetBlock;
      return rendered.has(block.expression.name)
        ? [[block.expression.name, block.body.nodes] as const]
        : [];
    })
  );
}

/** The snippet a `{@render}` calls, when it names one. */
function calleeOf(tag: AST.RenderTag): string | null {
  const call =
    tag.expression.type === 'ChainExpression'
      ? tag.expression.expression
      : tag.expression;
  return call.callee.type === 'Identifier' ? call.callee.name : null;
}

type Expression = AST.ExpressionTag['expression'];

/**
 * Whether the text beside an expression runs into it, so the two make one
 * class (`hero__logo--{size}`, `{a}{b}`); `undefined` is the value's edge.
 */
function glued(before: string | undefined, after: string | undefined): boolean {
  return (
    (before !== undefined && !/\s$/.test(before)) ||
    (after !== undefined && !/^\s/.test(after))
  );
}

/**
 * How Svelte writes a class value out (svelte/src/internal). A bare
 * `class={…}` goes through `clsx`, which drops every falsy value and `true`. A
 * quoted attribute's expression goes through `stringify` or `to_class`, which
 * drop only `null` and `undefined`. One in a template literal is written as
 * JavaScript writes it, `undefined` and all.
 */
type Writes = 'clsx' | 'stringify' | 'template';

/** Whether a value that is not a string adds no class where it is written. */
function writesNothing(value: unknown, writes: Writes): boolean {
  if (value === null || value === undefined) return writes !== 'template';
  return writes === 'clsx' && typeof value === 'boolean';
}

/** Whether a class expression can only give the classes `literals` finds. */
function onlyLiterals(node: Expression, writes: Writes): boolean {
  const inner = (e: Expression) => onlyLiterals(e, writes);
  switch (node.type) {
    case 'Literal':
      return (
        typeof node.value === 'string' || writesNothing(node.value, writes)
      );
    case 'Identifier':
      return node.name === 'undefined' && writesNothing(undefined, writes);
    case 'TemplateLiteral': {
      // Text that runs into an expression makes a class no literal holds.
      const text = (i: number) => node.quasis[i]?.value.cooked ?? '';
      const last = node.expressions.length - 1;
      return node.expressions.every(
        (expression, i) =>
          onlyLiterals(expression, 'template') &&
          !glued(
            i === 0 && text(0) === '' ? undefined : text(i),
            i === last && text(i + 1) === '' ? undefined : text(i + 1)
          )
      );
    }
    case 'ConditionalExpression':
      return inner(node.consequent) && inner(node.alternate);
    case 'LogicalExpression':
      // `a && 'x'` gives 'x' or a falsy `a`: `clsx` drops it, the others write it.
      return (
        ((node.operator === '&&' && writes === 'clsx') || inner(node.left)) &&
        inner(node.right)
      );
    // Only `clsx` reads an array or an object as classes, and drops a
    // boolean; the others write `a,b`, `[object Object]`, `true`.
    case 'ArrayExpression':
      return (
        writes === 'clsx' &&
        node.elements.every(
          (e) => e === null || (e.type !== 'SpreadElement' && inner(e))
        )
      );
    case 'ObjectExpression':
      return (
        writes === 'clsx' &&
        node.properties.every((p) => p.type === 'Property' && !p.computed)
      );
    case 'UnaryExpression':
      return writes === 'clsx' && node.operator === '!';
    case 'BinaryExpression':
      return writes === 'clsx' && node.operator !== '+';
    default:
      return false;
  }
}

/** What the builder could not read about an element, by element. */
const unread = new Map<Element, string>();
/** The elements whose hero layout comes from script. */
const layoutFromScript: Element[] = [];
/** The expressions each element's `style` attribute is built from. */
const scriptStyles = new Map<Element, Expression[]>();

/** Why an attribute hands its element to script, which may restyle it. */
function handedOver(
  a: AST.RegularElement['attributes'][number]
): string | null {
  switch (a.type) {
    case 'SpreadAttribute':
      return '{...spread}';
    case 'AttachTag':
      return '{@attach}';
    case 'UseDirective':
      return `use:${a.name}`;
    case 'TransitionDirective':
    case 'AnimateDirective':
      return `${a.type} ${a.name}`;
    case 'BindDirective':
      return a.name === 'this' ? 'bind:this' : null;
    default:
      return null;
  }
}

/**
 * Markup as a static DOM: every branch, every conditional class. A snippet in
 * `snippets` renders where `{@render}` places it, not where it is defined, and
 * `<svelte:head>` renders off the page. What it cannot read about an element
 * goes in `unread`: a class or id from script, a class that runs into an
 * expression, an attribute that hands it to script, a tag from script,
 * `{@html}`. An element whose hero layout comes from script goes in
 * `layoutFromScript`, for the caller to mark unless it is the org layout's.
 */
function build(
  nodes: ReadonlyArray<unknown>,
  parent: Element,
  snippets: ReadonlyMap<string, ReadonlyArray<unknown>>
): void {
  for (const node of nodes) {
    if (typeof node !== 'object' || node === null || !('type' in node))
      continue;
    if (node.type === 'SnippetBlock') {
      const block = node as AST.SnippetBlock;
      if (snippets.has(block.expression.name)) continue;
    }
    if (node.type === 'RenderTag') {
      const name = calleeOf(node as AST.RenderTag);
      const body = name ? snippets.get(name) : undefined;
      if (!name || !body) continue;
      // Without itself, so a snippet that renders itself stops.
      const rest = new Map(snippets);
      rest.delete(name);
      build(body, parent, rest);
      continue;
    }
    if (node.type === 'HtmlTag') {
      unread.set(parent, '{@html}');
      continue;
    }
    if (node.type === 'SvelteHead') {
      // No selector reaches the image through the document's head.
      build(
        (node as AST.SvelteHead).fragment.nodes,
        document.createElement('head'),
        snippets
      );
      continue;
    }
    if (node.type === 'SvelteBody' || node.type === 'SvelteDocument') {
      const target =
        node.type === 'SvelteBody' ? document.body : document.documentElement;
      for (const a of (node as AST.SvelteBody | AST.SvelteDocument)
        .attributes) {
        const why = handedOver(a);
        if (why) unread.set(target, why);
      }
      continue;
    }
    if (node.type === 'RegularElement' || node.type === 'SvelteElement') {
      const el = node as AST.RegularElement | AST.SvelteElement;
      const tag = el.type === 'RegularElement' ? el.name : literalTag(el);
      const dom = parent.appendChild(document.createElement(tag ?? 'div'));
      if (tag === null) unread.set(dom, '<svelte:element> tag from script');
      for (const a of el.attributes) {
        const why = handedOver(a);
        if (why) unread.set(dom, why);
        if (a.type === 'ClassDirective') dom.classList.add(a.name);
        if (a.type === 'StyleDirective')
          dom.setAttribute(
            'style',
            `${dom.getAttribute('style') ?? ''}${a.name}: 0;`
          );
        if (a.type !== 'Attribute') continue;
        const parts = Array.isArray(a.value) ? a.value : [a.value];
        const fromScript = parts.flatMap((p) =>
          typeof p === 'object' && p.type === 'ExpressionTag'
            ? [p.expression]
            : []
        );
        const textAt = (i: number) => {
          const part = parts[i];
          return typeof part === 'object' && part.type === 'Text'
            ? part.data
            : '';
        };
        const runsIn = parts.some(
          (part, i) =>
            typeof part === 'object' &&
            part.type === 'ExpressionTag' &&
            glued(
              i === 0 ? undefined : textAt(i - 1),
              i === parts.length - 1 ? undefined : textAt(i + 1)
            )
        );
        if (a.name === 'id' && fromScript.length > 0)
          unread.set(dom, 'id from script');
        // A quoted value is written out; a bare `class={…}` goes through clsx.
        const writes = Array.isArray(a.value) ? 'stringify' : 'clsx';
        if (
          a.name === 'class' &&
          !fromScript.every((e) => onlyLiterals(e, writes))
        )
          unread.set(dom, 'class from script');
        if (a.name === 'class' && runsIn)
          unread.set(dom, 'class runs into an expression');
        if (a.name === 'data-hero-layout' && fromScript.length > 0)
          layoutFromScript.push(dom);
        if (a.name === 'style' && fromScript.length > 0)
          scriptStyles.set(dom, fromScript);
        const text = parts
          .map((p) =>
            typeof p === 'object' && p.type === 'Text' ? p.data : ''
          )
          .join('');
        if (a.name === 'class') {
          for (const c of [...text.split(/\s+/), ...literals(parts)])
            if (/^[\w-]+$/.test(c)) dom.classList.add(c);
        } else if (a.name === 'style')
          dom.setAttribute(
            'style',
            `${dom.getAttribute('style') ?? ''}${text}`
          );
        else if (/^[\w-]+$/.test(a.name)) dom.setAttribute(a.name, text);
      }
      build(el.fragment.nodes, dom, snippets);
      continue;
    }
    // Blocks and components: their branches render into the same parent.
    for (const [key, child] of Object.entries(node))
      if (
        key !== 'metadata' &&
        typeof child === 'object' &&
        child !== null &&
        'type' in child &&
        child.type === 'Fragment' &&
        'nodes' in child &&
        Array.isArray(child.nodes)
      )
        build(child.nodes, parent, snippets);
  }
}

/** A `<svelte:element>`'s tag, when it is written as a string. */
function literalTag(el: AST.SvelteElement): string | null {
  return el.tag.type === 'Literal' && typeof el.tag.value === 'string'
    ? el.tag.value
    : null;
}

const LAYOUT_SOURCE = readFileSync(LAYOUT, 'utf8');
const layoutRoot = parse(LAYOUT_SOURCE, { modern: true });
const page = parse(readFileSync(PAGE, 'utf8'), { modern: true }).fragment;
const layout = layoutRoot.fragment;

type Declarator = {
  type: 'VariableDeclarator';
  id: { name?: unknown };
  init: { start: number; end: number } | null;
};

/** What the layout's script initialises `name` to, as written, spacing squashed. */
function initializerOf(name: string): string | undefined {
  const declarator = nodesOf(layoutRoot.instance).find(
    (node) =>
      node.type === 'VariableDeclarator' &&
      (node as Declarator).id.name === name
  ) as Declarator | undefined;
  if (!declarator?.init) return undefined;
  return LAYOUT_SOURCE.slice(declarator.init.start, declarator.init.end)
    .replace(/\s+/g, ' ')
    .replace(/\(\s/g, '(')
    .replace(/\s\)/g, ')');
}
build(
  layout.nodes,
  document.body,
  new Map([
    ...renderedSnippets(layout),
    ...renderedSnippets(page),
    ['children', page.nodes],
  ])
);
const wrapper = document.querySelector('.org-layout');
// Only the org layout's hero layout is driven: one from script elsewhere is
// a condition this DOM cannot decide.
for (const el of layoutFromScript)
  if (el !== wrapper) unread.set(el, 'hero layout from script');
const logo = document.querySelector('img.hero__logo');
const title = document.querySelector('.hero__title');

const where = (r: CssRule) => [...r.within, ...r.parents, r.selector].join(' ');
const named = (el: Element) =>
  `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`;

function matches(el: Element, selector: string, rule: CssRule): boolean {
  try {
    return el.matches(selector);
  } catch (error) {
    throw new Error(`${where(rule)}: cannot match "${selector}"`, {
      cause: error,
    });
  }
}

/** What a node is when it can write a stylesheet this test never reads. */
function writesCss(node: MarkupNode): string | null {
  if (node.type === 'HtmlTag') return '{@html}';
  if (
    node.type === 'RegularElement' &&
    (node as AST.RegularElement).name.toLowerCase() === 'style'
  )
    return '<style>';
  if (node.type !== 'SvelteElement') return null;
  const tag = literalTag(node as AST.SvelteElement);
  if (tag === null) return '<svelte:element> tag from script';
  return tag.toLowerCase() === 'style' ? '<style>' : null;
}

/** Markup in the page or the layout that can write global CSS, by file. */
const globalCss = (
  [
    ['OrgLanding.svelte', page],
    ['+layout.svelte', layout],
  ] as const
).flatMap(([file, fragment]) =>
  nodesOf(fragment).flatMap((node) => {
    const what = writesCss(node);
    return what ? [`${file}: ${what} at offset ${node.start}`] : [];
  })
);

/** Every stylesheet under `src`: global, so its keyframes and registrations reach any page. */
const SHEETS = sourceTexts('.css');
const keyframes = new Map<string, CssRule[]>();
for (const rule of [...rules, ...SHEETS.flatMap(cssRules)])
  for (const at of rule.within) {
    const name = KEYFRAMES_AT.exec(at)?.[1];
    if (name) keyframes.set(name, [...(keyframes.get(name) ?? []), rule]);
  }

const candidates = rules
  .filter((rule) => !rule.within.some((at) => KEYFRAMES_AT.test(at)))
  .map((rule) => ({ rule, selectors: selectorsOf(rule) }));

/** The rules that can reach `el` under any of `layouts`. */
function reaching(
  el: Element | null,
  layouts: ReadonlyArray<string>
): CssRule[] {
  if (!el || !wrapper) return [];
  return candidates
    .filter(({ rule, selectors }) =>
      layouts.some((value) => {
        wrapper.setAttribute('data-hero-layout', value);
        return selectors.some((s) => matches(el, s, rule));
      })
    )
    .map(({ rule }) => rule);
}

/**
 * The frames of the `@keyframes` a rule's animations run, in this page, the
 * layout or a global sheet. A name it cannot find, a layer whose name a
 * function may hold (`var()`, `attr()`, `if()`), and the parent's frames
 * taken by `inherit` fail rather than counting as no frames; a layer's math
 * and easing functions are its timings.
 */
function framesOf(rule: CssRule): CssRule[] {
  const names = [
    'animation',
    'animation-name',
    '-webkit-animation',
    '-webkit-animation-name',
  ].flatMap((property) => {
    const value = flatten(withoutImportant(rule.decls.get(property) ?? ''));
    if (value.trim().toLowerCase() === 'inherit')
      throw new Error(`${where(rule)} runs its parent's frames: ${property}`);
    return value.split(',').flatMap((layer) => {
      // A keyword names frames only when frames carry that name.
      const words = layer
        .trim()
        .split(/\s+/)
        .filter(
          (word) =>
            word !== '' &&
            (keyframes.has(word) || !ANIMATION_WORDS.has(word.toLowerCase())) &&
            !/^[-+]?[\d.]/.test(word)
        );
      // A name is never a function; any function but a timing may hold one.
      const idents = words.filter((word) => !word.endsWith('#'));
      if (
        idents.length === 0 &&
        words.some((word) => word.endsWith('#') && !TIMING_FN.test(word))
      )
        throw new Error(
          `${where(rule)} may name its frames in a function: ${layer}`
        );
      return idents;
    });
  });
  return names.flatMap((name) => {
    const frames = keyframes.get(name);
    if (!frames)
      throw new Error(
        `${where(rule)} runs frames this test cannot read: ${name}`
      );
    return frames;
  });
}

/** Every `@property` a sheet registers, at any depth (`@layer`, `@media`). */
function registrations(
  nodes: ReadonlyArray<AST.CSS.Rule | AST.CSS.Atrule | AST.CSS.Declaration>
): string[] {
  return nodes.flatMap((node) => {
    if (node.type === 'Declaration') return [];
    const own =
      node.type === 'Atrule' && node.name.toLowerCase() === 'property'
        ? [node.prelude.replace(/\/\*[\s\S]*?\*\//g, '').trim()]
        : [];
    return [...own, ...registrations(node.block?.children ?? [])];
  });
}

const logoRules = reaching(logo, HERO_LAYOUTS);
const around: Element[] = [];
for (let el = logo?.parentElement; el; el = el.parentElement) around.push(el);

describe('the hero logo', () => {
  test('the page renders inside the org layout, with the image and the title', () => {
    expect(logo).not.toBeNull();
    expect(logo?.closest('.org-layout .org-main')).not.toBeNull();
    expect(title).not.toBeNull();
    expect(HERO_LAYOUTS).toContain('logo-hero');
    expect(logoRules.length).toBeGreaterThan(2);
    // The global sheets are read, not empty: their shared keyframes resolve.
    expect(SHEETS.length).toBeGreaterThan(20);
    expect(keyframes.has('spin')).toBe(true);
  });

  test('a condition the static page cannot decide counts as met', () => {
    expect(
      undecided(
        ':global([data-theme="dark"]) .a:not(.b):hover + .c:nth-child(2n + 1):focus-visible'
      )
    ).toBe(':is(*) .a:is(*):is(*) ~ .c:is(*):is(*)');
    expect(
      undecided(':global(:not([data-hero-layout="split"])) .hero__title')
    ).toBe(':not([data-hero-layout="split"]) .hero__title');
    expect(
      undecided(':root:lang(ar) .a:dir(rtl):target:scope:enabled:has(:checked)')
    ).toBe(':root:is(*) .a:is(*):is(*):is(*):is(*):is(*)');
    expect(undecided('.a:not([data-x="("]) .b')).toBe('.a:is(*) .b');
    expect(unscaled('transform', 'translateY(calc(-1 * var(--space-1)))')).toBe(
      true
    );
    expect(unscaled('transform', 'translateZ(50px)')).toBe(false);
    expect(unscaled('translate', '0 0 50px')).toBe(false);
    expect(unscaled('translate', 'var(--lift)')).toBe(false);
    expect(unscaled('transform', 'translate3d(0, var(--space-4), 0)')).toBe(
      true
    );
    expect(unscaled('transform', 'translateZ(0)')).toBe(true);
    expect(unscaled('transform', 'translate3d(0, 0, 1px)')).toBe(false);
    expect(unscaled('transform', 'none !important')).toBe(true);
    expect(unscaled('rotate', '3deg')).toBe(true);
    expect(unscaled('rotate', 'y 60deg')).toBe(false);
    expect(unscaled('rotate', '3deg z')).toBe(true);
    expect(unscaled('rotate', '3deg 0 0 1')).toBe(true);
    expect(unscaled('rotate', '60deg y')).toBe(false);
    expect(unscaled('transform', 'rotate3d(0, 0, 1, 3deg)')).toBe(true);
    expect(unscaled('transform', 'rotate3d(0, 1, 0, 3deg)')).toBe(false);
    expect(unscaled('translate', 'if(media(width > 0): 0 0 50px)')).toBe(false);
    expect(unscaled('rotate', 'if(media(width > 0): y 60deg)')).toBe(false);
    // Only an end is the angle: a math function in the middle is an axis.
    expect(unscaled('rotate', 'calc(1) 0 0 60deg')).toBe(false);
    expect(unscaled('rotate', '0 calc(1) 0 60deg')).toBe(false);
    expect(unscaled('rotate', '0 0 1 3deg')).toBe(true);
    expect(unscaled('rotate', 'z var(--tilt)')).toBe(true);
    expect(unscaled('rotate', 'var(--tilt)')).toBe(false);
    expect(unscaled('rotate', 'initial')).toBe(true);
    // A reading that leaves a unit in the axis is not one a browser makes.
    expect(unscaled('rotate', '60deg 0 0 calc(1)')).toBe(true);
    expect(unscaled('rotate', 'calc(1deg) 0 0 calc(1)')).toBe(false);
    expect(unscaled('rotate', '0 0 1e3 60deg')).toBe(true);
  });

  test('every rule that can reach it sits in an at-rule a browser applies', () => {
    expect(
      logoRules.flatMap((r) => r.within.filter((at) => !MATCHABLE_AT.test(at)))
    ).toEqual([]);
  });

  test('every rule that can reach the image sizes it by the dial, at its own shape', () => {
    const allowed = new Map<string, string | null>([
      ['height', HEIGHT],
      ['width', 'auto'],
      ['object-fit', 'contain'],
      ['max-height', '45svh'],
    ]);
    const stray = [...logoRules, ...logoRules.flatMap(framesOf)].flatMap((r) =>
      [...r.decls]
        .filter(([property]) => SHAPE.test(property))
        .flatMap(([property, value]) =>
          allowed.get(property) === value
            ? []
            : [`${where(r)} { ${property}: ${value} }`]
        )
    );
    expect(stray).toEqual([]);
    // Blocks with the same selector merge, the later one winning.
    const base = logoRules.filter((r) => where(r) === '.hero__logo');
    const merged = new Map(base.flatMap((r) => [...r.decls]));
    expect(base.length).toBeGreaterThan(0);
    expect(merged.get('height')).toBe(HEIGHT);
    expect(merged.get('object-fit')).toBe('contain');
  });

  test('no rule redefines what its height reads, or scales what it sits in', () => {
    const reached = [logo, ...around].flatMap((el) =>
      reaching(el, HERO_LAYOUTS)
    );
    const inputs = [...reached, ...reached.flatMap(framesOf)].flatMap((r) =>
      [...r.decls.keys()]
        .filter((property) => DIAL_INPUTS.test(property))
        .map((property) => `${where(r)} { ${property} }`)
    );
    expect([...new Set(inputs)]).toEqual([]);
    // The base is set once per rule in the map below; a frame that animates
    // it would hold whatever it ends on.
    expect(
      logoRules
        .flatMap(framesOf)
        .filter((r) => r.decls.has('--_logo-base'))
        .map(where)
    ).toEqual([]);
    const scaled = around
      .flatMap((el) => reaching(el, HERO_LAYOUTS))
      .flatMap((r) => [r, ...framesOf(r)])
      .flatMap((r) =>
        [...r.decls]
          .filter(
            ([property, value]) =>
              SCALES.test(property) && !unscaled(property, value)
          )
          .map(([property, value]) => `${where(r)} { ${property}: ${value} }`)
      );
    expect([...new Set(scaled)]).toEqual([]);
  });

  test('nothing registers what its height reads, and nothing around it carries an inline style', () => {
    // A registered initial value replaces every fallback; `inherits: false`
    // cuts the dial off at the element that sets it. Svelte leaves
    // `@property` unscoped, so a component's registration is global too.
    const registered = [
      ...SHEETS.map((text) => parseCss(text).children),
      ...sourceTexts('.svelte')
        .filter((text) => /@property/i.test(text))
        .map((text) => parse(text, { modern: true }).css?.children ?? []),
    ].flatMap(registrations);
    // Each kind is read: a kit sheet's, a block's, and the page's.
    expect(registered).toContain('--_atmos-floor');
    expect(registered).toContain('--_benefit-figure-col');
    expect(registered).toContain('--_hero-ink');
    expect(registered.filter((name) => DIAL_INPUTS.test(name))).toEqual([]);
    // The org layout carries the brand's inputs, the dial among them, and
    // nothing that scales; nothing between it and the image may set a style
    // of its own.
    const carried = (wrapper?.getAttribute('style') ?? '')
      .split(';')
      .map((part) => part.split(':')[0].trim().toLowerCase())
      .filter(
        (name) =>
          SCALES.test(name) ||
          (DIAL_INPUTS.test(name) && !BRAND_INPUTS.has(name))
      );
    expect(carried).toEqual([]);
    // Its one style from script is the org's token overrides as
    // `tokenOverrideStyle` writes them, and nothing else: `--brand-` and a
    // brand key, or `--color-` and any key. (Entries that are not
    // well-formed are Codex-403d3.)
    const fromScript = (wrapper && scriptStyles.get(wrapper)) || [];
    expect(
      fromScript.map((e) => (e.type === 'Identifier' ? e.name : e.type))
    ).toEqual(['serverTokenOverrideStyle']);
    expect(initializerOf('serverTokenOverrideStyle')).toBe(
      '$derived(brandEditor.isClosed ? tokenOverrideStyle(serverTokenOverrides, serverDarkTokenOverrides) : undefined)'
    );
    const overrides = Object.fromEntries(
      [...BRAND_PREFIX_KEYS, 'space-48', 'density'].map((key) => [key, '1'])
    );
    const injected = (tokenOverrideStyle(overrides, overrides) ?? '')
      .split(';')
      .map((declaration) =>
        declaration.slice(0, declaration.indexOf(':')).trim()
      );
    expect(injected).toContain('--brand-hero-logo-scale');
    expect(
      injected.filter((name) => !/^--(?:brand|color)-/.test(name))
    ).toEqual([]);
    expect(
      injected.filter(
        (name) => DIAL_INPUTS.test(name) && !BRAND_INPUTS.has(name)
      )
    ).toEqual([]);
    expect(
      around
        .filter((el) => el !== wrapper && el.getAttribute('style') !== null)
        .map(named)
    ).toEqual([]);
  });

  test('nothing the builder cannot read sits where a selector reaches the image or the title through it', () => {
    // A selector reaches an element through it, its ancestors and the
    // siblings before each; markup there that script decides would decide a
    // selector this DOM cannot.
    const chain = (el: Element | null): Element[] => {
      const out: Element[] = [];
      for (let at = el; at; at = at.parentElement)
        for (let s: Element | null = at; s; s = s.previousElementSibling)
          out.push(s);
      return out;
    };
    expect(
      [...new Set([logo, title].flatMap(chain))].flatMap((el) => {
        const why = unread.get(el);
        return why ? [`${named(el)}: ${why}`] : [];
      })
    ).toEqual([]);
    // CSS the markup writes reaches the image from wherever it is written.
    expect(globalCss).toEqual([]);
  });

  test('takes its base from the spacing scale, 192px × density in logo-hero from md up', () => {
    const bases = Object.fromEntries(
      logoRules
        .filter((r) => r.decls.has('--_logo-base'))
        .map((r) => [where(r), r.decls.get('--_logo-base')])
    );
    expect(bases).toEqual({
      '.hero__logo': 'var(--space-14)',
      '@media (--below-sm) .hero__logo': 'var(--space-11)',
      [LOGO_HERO_RULE]: 'var(--space-48)',
      [`@media (--below-md) ${LOGO_HERO_RULE}`]: 'var(--space-32)',
    });
  });

  test('is capped once, in logo-hero, at 45% of the screen height', () => {
    const caps = logoRules
      .filter((r) => r.decls.has('max-height'))
      .map((r) => [where(r), r.decls.get('max-height')]);
    expect(caps).toEqual([[LOGO_HERO_RULE, '45svh']]);
  });

  test('carries no inline style that could outrank its rules', () => {
    // The builder writes a `style` attribute, and each `style:` directive,
    // onto the element.
    expect(logo?.getAttribute('style')).toBeNull();
  });

  test('in logo-hero sits under a centred title, whatever rule reaches it', () => {
    const aligns = reaching(title, ['logo-hero']).flatMap((r) =>
      ['text-align', 'text-align-last'].flatMap((p) =>
        r.decls.has(p) ? [`${p}: ${r.decls.get(p)}`] : []
      )
    );
    expect(aligns.length).toBeGreaterThan(0);
    expect(new Set(aligns)).toEqual(new Set(['text-align: center']));
  });
});
