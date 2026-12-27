/** Up, down, Home and End move between a list's links and buttons, beside Tab. */
export function rove(
  event: KeyboardEvent & { currentTarget: HTMLElement }
): void {
  const { key, currentTarget } = event;
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return;
  const stops = [
    ...currentTarget.querySelectorAll<HTMLElement>('a, button'),
  ].filter(
    (el) =>
      el.tabIndex >= 0 &&
      !el.hasAttribute('disabled') &&
      el.getClientRects().length > 0
  );
  const at = stops.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  event.preventDefault();
  const to =
    key === 'Home'
      ? 0
      : key === 'End'
        ? stops.length - 1
        : (at + (key === 'ArrowDown' ? 1 : -1) + stops.length) % stops.length;
  stops[to]?.focus();
}

/** Somebody is writing: a single key is theirs, not a shortcut. */
export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}
