/**
 * Where a hand is on a drawn page: a mouse that lies on it, or a thumb that
 * is down. The same for every page, because of its one rule: A CONTROL IS
 * NEVER PART OF IT. A press that begins on a link, a button or a way to pay
 * belongs to that alone, however long it is held or how far it slides, so
 * nothing here ever stops a click.
 */

/** What does something by itself when it is pressed. */
const CONTROL = 'a,audio,button,input,label,select,summary,textarea,video';

export interface HandAt {
  /** On the screen. */
  x: number;
  y: number;
  /** A thumb, not a mouse. */
  touch: boolean;
}

/** A button marked `data-hand` asks for a hand on it: it is both. */
const control = (on: Element) =>
  on.closest(CONTROL)?.matches(':not([data-hand])') ?? false;

/**
 * Tells where the hand is whenever that changes, and what it is on. The hand
 * is null when it is gone, or on a control; `on` is null when it has gone.
 * `lifted`: a thumb that was taken away, not one the browser took to scroll.
 */
export function hands(
  root: HTMLElement,
  signal: AbortSignal,
  tell: (hand: HandAt | null, on: Element | null, lifted: boolean) => void
): void {
  const quiet = { signal, passive: true };
  /** The thumb that is down. */
  let held: number | null = null;

  const at = (e: PointerEvent): HandAt => ({
    x: e.clientX,
    y: e.clientY,
    touch: e.pointerType !== 'mouse',
  });
  const target = (e: Event) => (e.target instanceof Element ? e.target : root);

  root.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'mouse' || !e.isPrimary || control(target(e)))
        return;
      held = e.pointerId;
      tell(at(e), target(e), false);
    },
    quiet
  );
  addEventListener(
    'pointermove',
    (e) => {
      const on = target(e);
      if (e.pointerType === 'mouse')
        tell(root.contains(on) && !control(on) ? at(e) : null, on, false);
      else if (e.pointerId === held) tell(at(e), on, false);
    },
    quiet
  );
  // When a thumb was only starting to scroll, the browser takes it back.
  const gone = (e: PointerEvent) => {
    if (e.pointerId !== held) return;
    held = null;
    tell(null, null, e.type === 'pointerup');
  };
  addEventListener('pointerup', gone, quiet);
  addEventListener('pointercancel', gone, quiet);
  document.addEventListener('mouseleave', () => tell(null, null, false), quiet);
  // A thumb that rests on the page is not asking for a menu. On a link it is.
  root.addEventListener(
    'contextmenu',
    (e) => {
      if (held !== null) e.preventDefault();
    },
    { signal }
  );
}
