/**
 * The sun goes along into For you. The water is lifted out of the page they
 * leave and stands over the one they come to, which is let in under it. There
 * For you says where its own sun is; the view draws back until this one
 * stands in the same place, at the same size, and then the picture is taken
 * away. Nothing is measured before it is there, so nothing can be out.
 *
 * NOBODY IS KEPT HERE EITHER: a press, a key or a turn of the wheel ends it
 * at once. If no sun of For you's asks for it (the page could not be read, or
 * draws none), the light opens onto the page as it does onto any other.
 */
import type { bringTheSun, Landing } from '../sky/horizon';

/** The water once it is lifted: over the window, and no part of any page. */
export interface Lifted {
  /** What it hangs in. */
  over: HTMLElement;
  /** The view draws back until this is the top of For you. */
  meet(ms: number, to: Landing): Promise<void>;
  open(ms: number): Promise<void>;
  /** It is let go of, and is gone from the window. */
  drop(): void;
}

/** For you's sky is drawn a moment after the page is there. No sooner than this is it missed. */
const ASKS_WITHIN = 1500;
/** The picture goes from over the one that is the same. */
const FADES = 240;
/** And when they do not want to wait for it. */
const CUT = 120;
/** A frame may be late, or none come at all. */
const LATE = 600;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Resolves once it is gone from the window. */
export function carryTheSun(
  lifted: Lifted,
  bring: typeof bringTheSun,
  ms: number,
  /** The navigation: done once the next page is there. */
  complete: Promise<void>
): Promise<void> {
  const { over } = lifted;
  const listening = new AbortController();
  const wide = innerWidth;

  const cut = new Promise<'cut'>((done) => {
    const now = () => done('cut');
    const quietly = { signal: listening.signal, passive: true, capture: true };
    for (const what of ['pointerdown', 'keydown', 'wheel']) {
      window.addEventListener(what, now, quietly);
    }
    // Turned round, the sun of the page is elsewhere. A phone's own bar,
    // coming or going, changes the height alone.
    window.addEventListener(
      'resize',
      () => innerWidth !== wide && now(),
      quietly
    );
  });
  /** As long as it takes, unless they press; and then it goes. */
  const then = async (going: Promise<void>) => {
    const first = await Promise.race([going, wait(ms + LATE), cut]);
    await end(first === 'cut' ? CUT : FADES);
  };

  let gone: () => void = () => {};
  const away = new Promise<void>((done) => {
    gone = done;
  });
  let ending = false;
  async function end(fades: number) {
    if (ending) return away;
    ending = true;
    takeBack();
    over.style.transition = `opacity ${fades}ms linear`;
    over.style.opacity = '0';
    if (fades) await wait(fades);
    listening.abort();
    lifted.drop();
    gone();
  }

  let asked = false;
  const takeBack = bring((to) => {
    asked = true;
    return then(lifted.meet(ms, to));
  });

  async function missed() {
    const sky = document.querySelector('.fy-sky');
    const first = await Promise.race([sky ? wait(ASKS_WITHIN) : null, cut]);
    if (asked || ending) return;
    if (first === 'cut') return end(CUT);
    takeBack();
    return then(lifted.open(ms));
  }
  // They went nowhere after all, or somewhere else: it has no place there.
  complete.then(missed, () => end(0));
  return away;
}
