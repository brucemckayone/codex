/**
 * A sheet that comes with the finger: pulled down from its top it follows,
 * and let go past a third of the way it is put down. Scrolled down inside,
 * the same pull scrolls the list back up and the sheet stays.
 *
 * The handlers go on the shared Dialog's panel. Its own way out runs on from
 * where the finger let go.
 */
const FAR_PX = 100;

/** Whether anything from what was touched up to the panel is scrolled down. */
function scrolledDown(from: EventTarget | null, panel: HTMLElement): boolean {
  let el = from instanceof Element ? from : null;
  for (; el && el !== panel; el = el.parentElement) {
    if (el.scrollTop > 0) return true;
  }
  return panel.scrollTop > 0;
}

type Touch = TouchEvent & { currentTarget: HTMLElement };

export function pullDown(open: () => boolean, close: () => void) {
  let panel: HTMLElement | null = null;
  let from = 0;
  let to = 0;

  // Put down by a pull and brought up again before it had gone: the same
  // panel comes back, which would still stand where it was let go.
  let released: HTMLElement | null = null;
  $effect(() => {
    if (!open() || !released) return;
    released.style.transform = '';
    released = null;
  });

  return {
    ontouchstart(event: Touch) {
      from = to = event.touches[0]?.clientY ?? 0;
      panel =
        event.touches.length > 1 ||
        scrolledDown(event.target, event.currentTarget)
          ? null
          : event.currentTarget;
      if (panel) panel.style.transition = '';
    },
    ontouchmove(event: Touch) {
      if (!panel) return;
      to = event.touches[0]?.clientY ?? to;
      panel.style.transform = to > from ? `translateY(${to - from}px)` : '';
    },
    ontouchend() {
      if (!panel) return;
      if (to - from > Math.min(FAR_PX, panel.offsetHeight / 3 || FAR_PX)) {
        released = panel;
        close();
      } else {
        // Back up on the look's own settle; at once where less motion is asked.
        panel.style.transition =
          'transform var(--duration-settle) var(--ease-settle)';
        panel.style.transform = '';
      }
      panel = null;
    },
    /** The system took the touch: it goes back and stays open. */
    ontouchcancel() {
      if (panel) panel.style.transform = '';
      panel = null;
    },
  };
}
