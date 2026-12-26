/**
 * The page that is leaving, kept. Kit takes a page away the moment the next
 * one is ready, wherever its elements stand, so what goes is a copy: what is
 * on the screen and nothing else, exactly where it stood.
 *
 * It is a picture and not a page. Nothing in it plays, loads, runs, takes the
 * focus or is read out, and it keeps nothing that is looked up by name: right
 * after the change Kit itself asks for `[autofocus]` and for the address's
 * `#id`, and a radio that kept its name would unset the real one.
 */
import { drawAgain } from './redraw';

export interface Still {
  /** Over the page and under the frame. It covers what comes until `open()`. */
  el: HTMLElement;
  /** What is in it, in the page's order. */
  parts: () => Element[];
  /** The copy of something on the page that left. */
  twin: (original: Element) => HTMLElement | SVGElement | null;
  /** The page dims while the next one loads: how far it had gone, 1 for not at all. */
  dim: number;
  /** From here what has arrived shows through. */
  open: () => void;
}

/**
 * Never copied: it runs, loads or plays, or it is only read by its parent. And
 * a dialog, which is over the page and not in it: its copy would lie in it.
 */
const LEFT_OUT = new Set([
  'script',
  'template',
  'link',
  'audio',
  'source',
  'track',
  'noscript',
  'dialog',
]);
/** What it would be found by, or would do something with. */
const TAKEN_OFF = ['id', 'name', 'form', 'autofocus', 'data-testid', 'for'];
/** How far past the edge of the screen still counts as on it. */
const EDGE = 40;
/** The widest a copied picture has to be. */
const SHARP = 1600;

/** What the layout says once for everything: the next page may say otherwise. */
const TOKENS = [
  ...[
    'background',
    'surface',
    'surface-secondary',
    'surface-glass',
    'lens',
    'text',
    'text-secondary',
    'text-muted',
    'heading',
    'line',
    'line-faint',
    'border',
    'focus',
    'deep',
    'glow',
  ].map((name) => `--color-${name}`),
  '--grain',
  '--panel',
  '--bar',
  '--space-page',
];

const px = (n: number) => `${n}px`;
const shown = (r: DOMRect) =>
  r.bottom > -EDGE &&
  r.top < innerHeight + EDGE &&
  r.right > -EDGE &&
  r.left < innerWidth + EDGE;

function bare<E extends Element>(copy: E): E {
  for (const name of TAKEN_OFF) copy.removeAttribute(name);
  return copy;
}

/** What it was laid out by, for a copy that is another kind of element. */
const DRESS = [
  'position',
  'top',
  'left',
  'right',
  'bottom',
  'zIndex',
  'display',
  'margin',
  'opacity',
  'objectFit',
  'objectPosition',
  'borderRadius',
  'transform',
  'gridArea',
] as const;
function dress(copy: HTMLElement, original: HTMLElement): void {
  const style = getComputedStyle(original);
  for (const name of DRESS) copy.style[name] = style[name];
  // A picture on a line of words has a size there; an empty box has none.
  if (style.display === 'inline') copy.style.display = 'inline-block';
  size(copy, original);
}
/** To the fraction: `offsetHeight` is rounded, and a long page adds that up. */
function size(copy: HTMLElement, original: HTMLElement): void {
  const { boxSizing, width, height } = getComputedStyle(original);
  Object.assign(copy.style, { boxSizing, width, height });
}

/** These are not cloned: one that plays or loads would do it again. */
const OF_ITS_KIND = /^(?:img|video|canvas|iframe|object|embed)$/;
function emptyBox(original: HTMLElement): HTMLElement {
  const copy = document.createElement('div');
  copy.className = original.className;
  dress(copy, original);
  return copy;
}

/** Something on a line stands on its own words: without them it would stand lower. */
function standsOnWords(original: HTMLElement): boolean {
  const { display } = getComputedStyle(original);
  const row = original.parentElement;
  return (
    display.startsWith('inline') ||
    (!!row && getComputedStyle(row).alignItems.includes('baseline'))
  );
}

/** What a canvas or a film shows now. A film not begun shows its cover. */
function frameOf(original: HTMLCanvasElement | HTMLVideoElement): HTMLElement {
  const film = original instanceof HTMLVideoElement;
  const width = film ? original.videoWidth : original.width;
  const height = film ? original.videoHeight : original.height;
  if (film && !(width && original.readyState > 1) && original.poster) {
    return imageOf(original.poster);
  }
  const copy = document.createElement('canvas');
  const k = Math.min(1, SHARP / (width || 1));
  copy.width = Math.round(width * k);
  copy.height = Math.round(height * k);
  try {
    if (width && height && (film || drawAgain(original))) {
      copy.getContext('2d')?.drawImage(original, 0, 0, copy.width, copy.height);
    }
  } catch {
    // It cannot be read: its place stays empty.
  }
  return copy;
}

/** In this turn, from the file that is already here: a picture that came a frame late would blink. */
function imageOf(src: string): HTMLImageElement {
  const copy = document.createElement('img');
  copy.decoding = 'sync';
  copy.alt = '';
  copy.src = src;
  return copy;
}

let made = 0;
/** A drawing refers to its own parts by id, so those get new names, and so do the references. */
export function copyDrawing(original: Element): Element {
  const copy = original.cloneNode(true) as Element;
  const all = [copy, ...copy.querySelectorAll('*')];
  const names = new Map<string, string>();
  for (const el of all) {
    if (!el.id) continue;
    names.set(el.id, `was${++made}-${el.id}`);
    el.id = names.get(el.id) ?? '';
  }
  if (names.size === 0) return copy;
  for (const el of all) {
    for (const { name, value } of [...el.attributes]) {
      if (!value.includes('#')) continue;
      const next = value.replace(/#([\w:.-]+)/g, (whole, id: string) =>
        names.has(id) ? `#${names.get(id)}` : whole
      );
      if (next !== value) el.setAttribute(name, next);
    }
  }
  return copy;
}

/** The copying of one page: which copy is whose, and how far along each row was. */
class Copying {
  readonly twins = new Map<Element, Element>();
  /** Emptied, in the page's order. */
  private readonly emptied: [HTMLElement, HTMLElement][] = [];
  private readonly along: [Element, number, number][] = [];

  of(node: Node): Node | null {
    if (node.nodeType === Node.TEXT_NODE) return node.cloneNode();
    if (!(node instanceof Element) || LEFT_OUT.has(node.localName)) return null;
    const copy = this.element(node);
    if (copy) this.twins.set(node, copy);
    return copy;
  }

  /** Rows and boxes are put as far along as they were, once they have a size. */
  settle(): void {
    for (const [copy, left, top] of this.along) {
      copy.scrollLeft = left;
      copy.scrollTop = top;
    }
  }

  /**
   * A margin inside a part can stand out below it, and is gone when the part
   * is emptied. What follows says how much is missing, from the top down.
   */
  giveBack(main: Element): void {
    for (const [original, copy] of this.emptied) {
      let at: Element | null = original;
      while (at && at !== main && !at.nextElementSibling) at = at.parentElement;
      const next = at === main ? null : at?.nextElementSibling;
      const twin = next && this.twins.get(next);
      if (!twin) continue;
      const missing =
        next.getBoundingClientRect().top - twin.getBoundingClientRect().top;
      if (Math.abs(missing) < 0.2) continue;
      const height = Number.parseFloat(getComputedStyle(copy).height) || 0;
      copy.style.height = px(Math.max(0, height + missing));
    }
  }

  private element(original: Element): Element | null {
    if (original.localName === 'svg') {
      return bare(copyDrawing(original));
    }
    if (!(original instanceof HTMLElement))
      return bare(original.cloneNode(true) as Element);
    const box = original.getBoundingClientRect();
    if (
      !box.width &&
      !box.height &&
      getComputedStyle(original).display === 'none'
    ) {
      return null;
    }
    const kind = OF_ITS_KIND.test(original.localName);
    if (
      box.width &&
      box.height &&
      !shown(box) &&
      (kind || !standsOnWords(original))
    ) {
      return this.place(original, kind);
    }
    if (
      original instanceof HTMLCanvasElement ||
      original instanceof HTMLVideoElement
    ) {
      const copy = frameOf(original);
      copy.className = original.className;
      dress(copy, original);
      return copy;
    }
    if (original instanceof HTMLImageElement) {
      const copy = imageOf(original.currentSrc || original.src);
      copy.className = original.className;
      copy.style.cssText = original.style.cssText;
      size(copy, original);
      return copy;
    }
    if (kind) return emptyBox(original);
    return this.box(original);
  }

  private box(original: HTMLElement): HTMLElement {
    const copy = bare(original.cloneNode(false) as HTMLElement);
    if (original.scrollLeft || original.scrollTop) {
      this.along.push([copy, original.scrollLeft, original.scrollTop]);
    }
    for (const child of original.childNodes) {
      const one = this.of(child);
      if (one) copy.appendChild(one);
    }
    // What was typed or ticked comes along by itself; what was chosen does not.
    if (original instanceof HTMLSelectElement && 'selectedIndex' in copy) {
      copy.selectedIndex = original.selectedIndex;
    }
    return copy;
  }

  /** Off the screen: only the room it took, so all the rest stays where it was. */
  private place(original: HTMLElement, kind: boolean): HTMLElement {
    const copy = kind
      ? emptyBox(original)
      : bare(original.cloneNode(false) as HTMLElement);
    size(copy, original);
    copy.style.minHeight = '0';
    copy.style.visibility = 'hidden';
    this.emptied.push([original, copy]);
    return copy;
  }
}

/** What goes on and on (a stage's halo breathes) stands in the copy where it was. */
function holdAnimations(main: Element, twins: Map<Element, Element>): void {
  for (const one of document.getAnimations?.() ?? []) {
    const { effect } = one;
    if (!('animationName' in one) || !(effect instanceof KeyframeEffect))
      continue;
    const { target, pseudoElement } = effect;
    if (!target || pseudoElement || !main.contains(target)) continue;
    const copy = twins.get(target) ?? inDrawing(target, twins);
    if (!(copy instanceof HTMLElement || copy instanceof SVGElement)) continue;
    const { delay = 0 } = effect.getTiming();
    const at = Math.round(delay - Number(one.currentTime ?? 0));
    copy.style.setProperty('animation-delay', `${at}ms`, 'important');
  }
}

/** A drawing is copied whole, so its parts are found by their place in it. */
function inDrawing(
  part: Element,
  twins: Map<Element, Element>
): Element | undefined {
  const drawing = part.closest('svg');
  const copy = drawing && twins.get(drawing);
  if (!copy) return undefined;
  const at = [...drawing.querySelectorAll('*')].indexOf(part);
  return copy.querySelectorAll('*')[at];
}

/**
 * A dialog lies over the whole screen: the finish of a portal. The app's
 * shared one stands under the body, not in the page. (The menu of a phone
 * shuts itself in the press, before the page is copied.)
 */
export const isCovered = (): boolean =>
  [
    ...document.querySelectorAll(
      'dialog[open], [role="dialog"], [role="alertdialog"]'
    ),
  ].some((one) => {
    const { left, top, right, bottom } = one.getBoundingClientRect();
    return (
      left < 1 && top < 1 && right > innerWidth - 1 && bottom > innerHeight - 1
    );
  });

/** The paper the page stood on, lying where it lay. */
function paper(el: HTMLElement, layout: Element, left: number): void {
  const style = getComputedStyle(layout);
  const at = layout.getBoundingClientRect();
  el.style.backgroundColor = style.backgroundColor;
  el.style.backgroundImage = style.backgroundImage;
  el.style.backgroundSize = style.backgroundSize;
  el.style.backgroundPosition = `${px(at.left - left)} ${px(at.top)}`;
}

/** The land a page ends in, if its end is on the screen, and where on it. */
function land(
  main: Element,
  box: DOMRect
): { el: HTMLElement; top: number } | null {
  const style = getComputedStyle(main, '::after');
  const height = Number.parseFloat(style.height);
  if (!height || style.backgroundImage === 'none' || !style.backgroundImage) {
    return null;
  }
  const top = box.bottom - height;
  if (top > innerHeight) return null;
  const el = document.createElement('i');
  el.className = 'dr-was__land';
  el.style.height = px(height);
  el.style.backgroundImage = style.backgroundImage;
  return { el, top };
}

/**
 * Take it, and lay it over the page. The page is still there and has not
 * moved, so nothing is seen to change.
 */
export function takeStill(main: HTMLElement, layout: HTMLElement): Still {
  const box = main.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'dr-was';
  el.inert = true;
  el.setAttribute('aria-hidden', 'true');

  const said = getComputedStyle(layout);
  for (const name of TOKENS) {
    const value = said.getPropertyValue(name);
    if (value) el.style.setProperty(name, value);
  }
  el.style.color = said.color;
  el.style.colorScheme = said.colorScheme;
  const { paddingTop, paddingLeft, paddingRight } = getComputedStyle(main);
  Object.assign(el.style, {
    left: px(box.left),
    width: px(box.width),
    paddingTop,
    paddingLeft,
    paddingRight,
  });
  paper(el, layout, box.left);

  const copying = new Copying();
  const page = document.createElement('div');
  page.className = 'dr-was__page';
  // Under a dialog that hides all of it there was no page to be seen: only its paper leaves.
  const originals = isCovered() ? [] : [...main.children];
  for (const node of originals) {
    const copy = copying.of(node);
    if (copy) page.appendChild(copy);
  }
  const ending = land(main, box);
  el.appendChild(page);
  if (ending) el.appendChild(ending.el);
  main.appendChild(el);

  // As far down as the page is; a thing that sticks then sticks where it did.
  // What the page keeps clear at its foot is not in here, so the room is made.
  page.style.minHeight = px(scrollY + innerHeight);
  el.scrollTop = scrollY;
  if (ending) ending.el.style.top = px(ending.top + el.scrollTop);
  copying.settle();
  holdAnimations(main, copying.twins);
  // Whatever a margin does differently in here is taken back.
  const first = originals.find((one) => {
    const r = one.getBoundingClientRect();
    return (
      r.width > 0 && r.height > 0 && getComputedStyle(one).position !== 'fixed'
    );
  });
  const twin = first && copying.twins.get(first);
  if (first && twin) {
    const a = first.getBoundingClientRect();
    const b = twin.getBoundingClientRect();
    if (Math.abs(a.top - b.top) > 0.4) page.style.top = px(a.top - b.top);
    if (Math.abs(a.left - b.left) > 0.4) page.style.left = px(a.left - b.left);
  }
  copying.giveBack(main);

  let dim = 1;
  if (first && twin) {
    const { opacity } = getComputedStyle(first);
    if (opacity !== getComputedStyle(twin).opacity) {
      page.style.opacity = opacity;
      dim = Number(opacity);
    }
  }

  return {
    el,
    dim,
    parts: () => [...page.children, ...(ending ? [ending.el] : [])],
    twin: (original) => {
      const copy = copying.twins.get(original);
      return copy instanceof HTMLElement || copy instanceof SVGElement
        ? copy
        : null;
    },
    open: () => {
      el.style.background = 'none';
    },
  };
}
