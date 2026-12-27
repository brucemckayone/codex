/**
 * A portal's red drawing takes its colours where it is pointed at, from there
 * outward, and whole when it is reached with the keyboard.
 *
 * The colours are the cover's own: the photograph the drawing was made from,
 * printed through the drawing's lines, so it stays a drawing. It is asked for
 * when somebody first points, never before. Where any of it fails, the drawing
 * is as it was. On a phone there is nothing to point with, and nothing is lost.
 *
 * Only in something that can be pressed: a drawing that leads nowhere says
 * nothing by changing. No stylesheet holds this, for the shared one is full.
 */
import type { Attachment } from 'svelte/attachments';
import { reducedMotion } from '$lib/motion/view-transition';

/** How far from the pointer the colours go. */
const REACH = '--its-reach';
/** A third of the screen at most: 13rem is that much of one 612 pixels wide. */
const near = () => (innerWidth < 612 ? '34vw' : '13rem');
const WHOLE = '110rem';
const GROWS = `${REACH} 1s cubic-bezier(.2, .7, .2, 1), opacity .12s`;
const GOES = `${REACH} .7s cubic-bezier(.3, .6, .2, 1), opacity .4s .25s`;
const CIRCLE = `radial-gradient(circle at var(--its-x) var(--its-y), #000 calc(var(${REACH}) * .3), #000a calc(var(${REACH}) * .62), transparent var(${REACH}))`;

/** A length moves only once the browser has been told that it is one. */
let told = false;
function tell() {
  if (told) return;
  told = true;
  try {
    CSS.registerProperty({
      name: REACH,
      syntax: '<length>',
      inherits: false,
      initialValue: '0px',
    });
  } catch {
    // It is told already, or cannot be: then the colours come at once.
  }
}

/** The size of a picture that covers a box, as `object-fit: cover` has it. */
const covers = (w: number, h: number, ratio: number) =>
  [Math.max(w, h * ratio), Math.max(h, w / ratio)] as const;
const px = ([w, h]: readonly [number, number]) => `${w}px ${h}px`;
const ratioOf = (img: HTMLImageElement) => img.naturalWidth / img.naturalHeight;

export function takesColours(
  cover: string | null | undefined
): Attachment<HTMLImageElement> {
  return (img) => {
    const pressed = img.closest<HTMLElement>('a, button, .cd');
    if (!pressed || !cover) return;
    const from = cover;

    let colours: HTMLElement | null = null;
    let photo: HTMLImageElement | null = null;
    let reach: string | null = null;

    /** Over the drawing, to the same measure: both can be another size by now. */
    function lay() {
      if (!photo || !colours) return;
      const { offsetLeft, offsetTop, offsetWidth: w, offsetHeight: h } = img;
      const drawn = covers(w, h, ratioOf(img));
      Object.assign(colours.style, {
        left: `${offsetLeft}px`,
        top: `${offsetTop}px`,
        width: `${w}px`,
        height: `${h}px`,
        background: `url("${photo.src}") center / ${px(covers(...drawn, ratioOf(photo)))} no-repeat`,
        mask: `url("${img.src}") center / ${px(drawn)} no-repeat, ${CIRCLE}`,
        maskComposite: 'intersect',
      });
    }

    function show() {
      if (!colours) return;
      const still = reducedMotion();
      colours.style.transition = still ? 'none' : reach ? GROWS : GOES;
      colours.style.opacity = reach ? '1' : '0';
      colours.style.setProperty(REACH, reach ?? '0px');
    }

    async function ask(url: string) {
      const asked = new Image();
      photo = asked;
      asked.src = url;
      // A mask reads its picture across addresses, which an <img> need not be
      // let to. Refused, a browser leaves the mask out and the bare photograph
      // would lie there: so it is read that way first.
      const lines = new Image();
      lines.crossOrigin = 'anonymous';
      lines.src = img.src;
      try {
        await Promise.all([asked.decode(), lines.decode()]);
      } catch {
        return;
      }
      // The page may have moved on while it came.
      if (!img.isConnected || photo !== asked) return;
      tell();
      const layer = document.createElement('span');
      layer.dataset.itsColours = '';
      layer.style.cssText =
        'position: absolute; pointer-events: none; opacity: 0';
      colours = layer;
      at(...where);
      lay();
      img.insertAdjacentElement('afterend', layer);
      // Its first state is a state: from there it grows.
      void getComputedStyle(layer).opacity;
      show();
    }

    let where: [string, string] = ['50%', '50%'];
    function at(x: string, y: string) {
      where = [x, y];
      colours?.style.setProperty('--its-x', x);
      colours?.style.setProperty('--its-y', y);
    }

    function take(far: string) {
      if (reach === far) return;
      // The other theme's drawing is in the page too, and is not shown.
      if (!img.offsetWidth || !img.naturalWidth) return;
      if (!CSS.supports('mask-composite', 'intersect')) return;
      reach = far;
      if (!photo) void ask(from);
      lay();
      show();
    }
    function leave() {
      reach = null;
      show();
    }

    function point(event: PointerEvent) {
      if (event.pointerType === 'touch') return;
      const box = img.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      if (x > 0 && y > 0 && x < box.width && y < box.height) {
        at(`${x}px`, `${y}px`);
      } else if (!reach) at('50%', '50%');
      take(near());
    }
    function reached({ target }: FocusEvent) {
      if (!(target instanceof Element && target.matches(':focus-visible')))
        return;
      at('50%', '50%');
      take(WHOLE);
    }

    pressed.addEventListener('pointermove', point, { passive: true });
    pressed.addEventListener('pointerleave', leave);
    pressed.addEventListener('focusin', reached);
    pressed.addEventListener('focusout', leave);
    return () => {
      pressed.removeEventListener('pointermove', point);
      pressed.removeEventListener('pointerleave', leave);
      pressed.removeEventListener('focusin', reached);
      pressed.removeEventListener('focusout', leave);
      photo = null;
      colours?.remove();
    };
  };
}
