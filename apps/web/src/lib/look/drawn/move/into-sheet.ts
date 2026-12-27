/**
 * On a phone a card brings its piece up in a sheet, and its picture leaves
 * the card and lands in the sheet as that rises. The sheet is every space's
 * (`$lib/components/piece/PiecePeek.svelte`) and knows nothing of this: it
 * says that it is there (`data-peek-open`), still below the screen, and how
 * high it will stand (`--pc-peek`).
 *
 * The copy flies in a layer that already stands where the sheet will, and
 * moves as the sheet does when that changes. So the picture lands where the
 * sheet has its own, whatever the page that comes into it does meanwhile.
 *
 * It is down before the sheet is up. A touch on the sheet, a pull, or a page
 * that has no picture there lets go of it at once. Where it cannot be drawn
 * the sheet rises as everywhere else, with the picture in it.
 */
import { tick } from 'svelte';
import { reducedMotion } from '$lib/motion/view-transition';
import { peekState } from '$lib/piece/peek-state.svelte';
import { onceLaidOut } from '$lib/utils/once-laid-out';
import { EASE, flyPicture } from './paths';
import { holderOf, stoodIn } from './travel';

/** Shorter than the sheet's own rise (`--duration-settle`), and begun before it. */
const FLIES = 420;
/** Over the sheet's own, which is the same but for its torn edge. */
const FADES = 120;
/** As near as this the page has its picture where the sheet had it. */
const NEAR = 6;
/** On the sheet for as long as its own picture is still on the way. */
const LANDING = 'data-landing';

const OPEN = 'data-peek-open';
const WAITS = '.piece-peek-wait__pic';
const PICTURE = '[data-travels^="picture:"]';

type Place = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

/** The picture the sheet has: the card's, held until its page is there, else the page's own. */
const pictureIn = (sheet: Element) =>
  sheet.querySelector(`${WAITS}:has(img)`) ?? sheet.querySelector(PICTURE);

/** Where that is, from the sheet's own corner. */
function placeIn(sheet: Element): Place | null {
  const picture = pictureIn(sheet);
  if (!picture) return null;
  const { left, top, width, height } = picture.getBoundingClientRect();
  return width > 0
    ? { left, top: top - sheet.getBoundingClientRect().top, width, height }
    : null;
}
const isNear = (a: Place, b: Place | null) =>
  !!b &&
  (['left', 'top', 'width', 'height'] as const).every(
    (side) => Math.abs(a[side] - b[side]) <= NEAR
  );

/** The picture of the card that was pressed, on its way. Returns how to let go of it. */
function fly(sheet: HTMLElement, card: Element): (() => void) | null {
  const [from] = stoodIn([card], true).filter(({ how }) => how === 'picture');
  const held = pictureIn(sheet);
  const to = placeIn(sheet);
  const high = Number.parseFloat(sheet.style.getPropertyValue('--pc-peek'));
  if (!from?.copy || !to || !high || !sheet.parentElement) return null;

  const layer = document.createElement('div');
  layer.className = 'dr-landing';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.setProperty('--pc-peek', `${high}px`);
  const { copy } = from;
  copy.classList.add('dr-fly', 'dr-fly--picture');
  copy.style.width = `${to.width}px`;
  copy.style.height = `${to.height}px`;
  layer.appendChild(copy);
  const { box, round } = from;
  const {
    frames: [begins, ends],
  } = flyPicture(
    {
      left: box.left,
      top: box.top - (innerHeight - high),
      width: box.width,
      height: box.height,
      round,
    },
    { ...to, round: 0 }
  );
  // Its upper corners are the sheet's.
  const lands = {
    ...ends,
    clipPath: 'inset(0px round var(--_r) var(--_r) 0 0)',
  };
  sheet.setAttribute(LANDING, '');
  sheet.parentElement.appendChild(layer);
  const flight = copy.animate([begins, lands], {
    duration: FLIES,
    easing: EASE,
    fill: 'both',
  });

  const heard = new AbortController();
  let down = false;
  let asked: (() => void) | null = null;
  function land() {
    if (down) return;
    down = true;
    watch.disconnect();
    heard.abort();
    asked?.();
    sheet.removeAttribute(LANDING);
    const gone = () => layer.remove();
    copy
      .animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: FADES,
        fill: 'both',
      })
      .finished.then(gone, gone);
  }
  const watch = new MutationObserver(() => {
    if (
      !sheet.isConnected ||
      sheet.dataset.snap === 'full' ||
      'drag' in sheet.dataset
    ) {
      return land();
    }
    const now = sheet.style.getPropertyValue('--pc-peek');
    if (now !== layer.style.getPropertyValue('--pc-peek')) {
      layer.style.setProperty('--pc-peek', now);
    }
    // Its page has come. Where that has its picture is asked once it is laid out.
    if (!asked && held && !held.isConnected) {
      asked = onceLaidOut(() => {
        if (!isNear(to, placeIn(sheet))) land();
      });
    }
  });
  watch.observe(sheet, {
    attributes: true,
    attributeFilter: ['style', 'data-snap', 'data-drag'],
    childList: true,
    subtree: true,
  });
  for (const touch of ['pointerdown', 'touchstart', 'wheel']) {
    sheet.addEventListener(touch, land, {
      passive: true,
      signal: heard.signal,
    });
  }
  flight.finished.then(land, land);
  return () => {
    land();
    layer.remove();
  };
}

/** From here on, while the look's frame stands. Returns how to stop. */
export function intoSheet(): () => void {
  const root = document.documentElement;
  let letGo: (() => void) | null = null;
  async function changed() {
    letGo?.();
    letGo = null;
    if (!root.hasAttribute(OPEN) || reducedMotion()) return;
    // It has said how high it will stand by then, and nothing is painted yet.
    await tick();
    if (!root.hasAttribute(OPEN)) return;
    const sheet = document.querySelector<HTMLElement>('[data-piece-peek]');
    const card = peekState.open?.from;
    if (sheet && card?.isConnected) letGo = fly(sheet, holderOf(card));
  }
  const watch = new MutationObserver(() => void changed());
  watch.observe(root, { attributes: true, attributeFilter: [OPEN] });
  return () => {
    watch.disconnect();
    letGo?.();
  };
}
