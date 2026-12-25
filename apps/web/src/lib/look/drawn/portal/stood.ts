/**
 * The path's list beside a practice stays where it stood from one practice to
 * the next: each has a list of its own, and it began at the top every time.
 * It moves only when the one they are at is out of sight in it.
 */
import type { Attachment } from 'svelte/attachments';

/** How far down each portal's list stood. */
const stood = new Map<string, number>();
/** At its foot the list fades into its own end: a line there is not in sight. */
const FOOT = 60;

export function keepsPlace(course: string): Attachment<HTMLElement> {
  return (list) => {
    list.scrollTop = stood.get(course) ?? 0;
    const here = list.querySelector('[aria-current]')?.getBoundingClientRect();
    if (here) {
      const top = here.top - list.getBoundingClientRect().top;
      const tall = list.clientHeight;
      if (top < 0 || top + here.height > tall - FOOT) {
        list.scrollTop = Math.max(0, list.scrollTop + top - tall * 0.45);
      }
    }
    const keep = () => stood.set(course, list.scrollTop);
    keep();
    list.addEventListener('scroll', keep, { passive: true });
    return () => list.removeEventListener('scroll', keep);
  };
}
