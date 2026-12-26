/**
 * The player's keys, on the page of what plays: space or K plays, J and L go
 * fifteen seconds, M is the sound, F the whole screen, T cinema, N the next.
 * Left and right go fifteen seconds too, but only from inside the stage:
 * anywhere else on the page they are a row's.
 */
import { isUnder } from './over';

export type Key =
  | 'toggle'
  | 'back'
  | 'on'
  | 'sound'
  | 'full'
  | 'cinema'
  | 'next';

const KEYS: Record<string, Key> = {
  ' ': 'toggle',
  k: 'toggle',
  j: 'back',
  l: 'on',
  m: 'sound',
  f: 'full',
  t: 'cinema',
  n: 'next',
};

const ARROWS: Record<string, Key> = { ArrowLeft: 'back', ArrowRight: 'on' };

/** Where a key is somebody's own: a field, a menu. Under a panel it is the panel's. */
const THEIRS =
  'input:not([type="range"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="menu"], [role="listbox"]';

/** What a key asks of the player on this stage, or null when it is not the player's. */
export function keyOf(event: KeyboardEvent, stage: Element | null): Key | null {
  if (event.defaultPrevented) return null;
  if (event.metaKey || event.ctrlKey || event.altKey) return null;
  const at = event.target instanceof Element ? event.target : null;
  if (at?.closest(THEIRS) || isUnder(stage)) return null;
  // Space presses what has the focus.
  if (event.key === ' ' && at?.closest('button, a, summary')) return null;
  const arrow = ARROWS[event.key];
  // A slider moves by them itself: how loud, or how far.
  if (arrow) return stage?.contains(at) && !at?.matches('input') ? arrow : null;
  return KEYS[event.key.toLowerCase()] ?? null;
}
