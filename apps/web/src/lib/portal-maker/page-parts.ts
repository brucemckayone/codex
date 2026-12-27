/**
 * The parts of a sales page, by one set of names, whichever page it is. The
 * drawn pages carry the names themselves (`data-part`); today's page has
 * chapters, by the section each was made from.
 */
import { GO_EVENT } from '$lib/components/portal-page/drawn/props';
import type { PagePart } from './page-talk';

/** Today's chapters, by their section (`PortalSalesPage`, `data-kind`). */
const CHAPTER: Record<string, PagePart> = {
  hero: 'start',
  problem: 'why',
  transformation: 'after',
  benefits: 'feel',
  preview: 'reel',
  instructor: 'guide',
  testimonials: 'voices',
  faq: 'faq',
  pricing: 'price',
};
/** Some pages say it inside another part. It is where its words are. */
const SAID: Record<string, string> = {
  why: '[data-word="forYou"], [data-word="needs"]',
};
/** Said together on some pages: the one stands where the other is asked for. */
const BESIDE: Record<string, PagePart> = { why: 'after', after: 'why' };

const chapterOf = (part: PagePart) =>
  Object.keys(CHAPTER).find((kind) => CHAPTER[kind] === part);

/** Where a part stands on the page; null when this page has none. */
export function findPart(root: ParentNode, part: PagePart): HTMLElement | null {
  return (
    standing(root, part) ??
    (SAID[part]
      ? (root
          .querySelector(SAID[part])
          ?.closest<HTMLElement>('[data-part], .pp-ch') ?? null)
      : null)
  );
}
function standing(root: ParentNode, part: PagePart): HTMLElement | null {
  // A page may name a part again where only a piece of it stands.
  const named = `[data-part="${CSS.escape(part)}"]`;
  const own =
    root.querySelector<HTMLElement>(`#${CSS.escape(part)}${named}`) ??
    root.querySelector<HTMLElement>(named);
  if (own) return own;
  const stage = /^stage-(\d+)$/.exec(part);
  if (stage) {
    // Past six stages today's page has three to a screen.
    const one = root.querySelectorAll('.pp-ch .pp-stage__one')[
      Number(stage[1]) - 1
    ];
    return one?.closest<HTMLElement>('.pp-ch') ?? null;
  }
  const kind = chapterOf(part);
  return kind
    ? root.querySelector<HTMLElement>(`.pp-ch[data-kind="${kind}"]`)
    : null;
}

/**
 * "It grows around you" says who it is for over the list of all its stages, a
 * part nobody writes in. It goes by what is written there.
 */
const nameOf = (el: Element | null, part: PagePart): PagePart =>
  part === 'whole' && el?.querySelector('[data-word="forYou"]') ? 'why' : part;

/** The part something on the page belongs to. */
export function partOf(on: Element): PagePart | null {
  const own = on.closest<HTMLElement>('[data-part]');
  if (own?.dataset.part) return nameOf(own, own.dataset.part);
  const chapter = on.closest<HTMLElement>('.pp-ch');
  if (!chapter) return null;
  const stage =
    on.closest('.pp-stage__one') ?? chapter.querySelector('.pp-stage__one');
  if (stage) {
    const all = [
      ...(chapter.parentElement ?? chapter).querySelectorAll('.pp-stage__one'),
    ];
    return `stage-${all.indexOf(stage) + 1}`;
  }
  return CHAPTER[chapter.dataset.kind ?? ''] ?? null;
}

/**
 * The part somebody is reading: the one that lies a quarter down. Further down,
 * a short part that was just gone to would already have given way to the next.
 */
export function partInView(doc: Document): PagePart | null {
  // A drawn page knows where it is, also where nothing scrolls.
  const here = doc.querySelector<HTMLElement>('[data-here]')?.dataset.here;
  if (here) return nameOf(standing(doc, here), here);
  const at = (doc.defaultView?.innerHeight ?? 0) / 4;
  let found: PagePart | null = null;
  for (const el of doc.querySelectorAll('[data-part], .pp-ch')) {
    const { top, bottom } = el.getBoundingClientRect();
    if (top <= at && bottom > at) found = partOf(el) ?? found;
  }
  return found;
}

/** Tells the part in view, once for each. Gives back what stops it. */
export function watchParts(
  doc: Document,
  tell: (part: PagePart) => void
): () => void {
  const view = doc.defaultView;
  if (!view) return () => {};
  let due = 0;
  let last: PagePart | null = null;
  const look = () => {
    due = 0;
    const part = partInView(doc);
    if (part && part !== last) tell(part);
    last = part ?? last;
  };
  const soon = () => {
    due ||= view.requestAnimationFrame(look);
  };
  // Caught on its way down: today's page scrolls in a box of its own.
  doc.addEventListener('scroll', soon, { capture: true, passive: true });
  view.addEventListener('resize', soon);
  const says = new view.MutationObserver(soon);
  says.observe(doc.body, { subtree: true, attributeFilter: ['data-here'] });
  soon();
  return () => {
    says.disconnect();
    view.cancelAnimationFrame(due);
    doc.removeEventListener('scroll', soon, { capture: true });
    view.removeEventListener('resize', soon);
  };
}

/**
 * Bring a part into view. The page moves, and only the page: the browser's own
 * `scrollIntoView` moves the one round the frame too. A part this page doesn't
 * have leaves it where it is.
 */
export function goToPart(doc: Document, part: PagePart): boolean {
  const to =
    findPart(doc, part) ?? (BESIDE[part] ? findPart(doc, BESIDE[part]) : null);
  const view = doc.defaultView;
  if (!to || !view) return false;
  // A page whose parts do not lie one under another goes there itself.
  const asked = new CustomEvent(GO_EVENT, {
    detail: { part: to.dataset.part },
    cancelable: true,
  });
  if (to.closest('.dp')?.dispatchEvent(asked) === false) return true;
  // Where the price begins with the title again, the page's own button goes on
  // to the ways to pay. So does this: they are what is being set.
  const place =
    (part === 'price' && to.querySelector<HTMLElement>('#ways')) || to;
  const still = view.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const behavior = still ? 'instant' : 'smooth';
  const scroller = to.closest<HTMLElement>('.pp-scroll');
  if (scroller) scroller.scrollTo({ top: to.offsetTop, behavior });
  else {
    const margin =
      Number.parseFloat(view.getComputedStyle(place).scrollMarginTop) || 0;
    const top = place.getBoundingClientRect().top + view.scrollY - margin;
    view.scrollTo({ top: Math.max(0, top), behavior });
  }
  return true;
}
