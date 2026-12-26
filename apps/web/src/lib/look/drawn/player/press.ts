/**
 * A press on the picture of what plays. Twice quickly at one side goes
 * fifteen seconds that way; once does what once does. A mouse is not made to
 * wait for the second: a finger is, and only while the controls are there.
 */
const TWICE_MS = 280;

export function twice(does: {
  once: (touch: boolean) => void;
  twice: (side: 'back' | 'on') => void;
}) {
  let touch = false;
  let last: { at: number; side: 'back' | 'on' } | null = null;
  let waits: ReturnType<typeof setTimeout> | undefined;
  return {
    /** A click does not say in every browser what made it. */
    onpointerdown(event: PointerEvent): void {
      touch = event.pointerType === 'touch';
    },
    onclick(event: MouseEvent): void {
      if (!touch) {
        does.once(false);
        return;
      }
      const box = (event.currentTarget as Element).getBoundingClientRect();
      const side =
        event.clientX < box.left + box.width / 2 ? ('back' as const) : 'on';
      clearTimeout(waits);
      if (last && last.side === side && event.timeStamp - last.at < TWICE_MS) {
        last = null;
        does.twice(side);
        return;
      }
      last = { at: event.timeStamp, side };
      waits = setTimeout(() => does.once(true), TWICE_MS);
    },
    stop(): void {
      clearTimeout(waits);
    },
  };
}
