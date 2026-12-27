/** Asks a drawn page for one of its parts, as the portal maker does: somebody is typing beside it. */
import { GO_EVENT } from '../props';

export function askFor(part: string): { went: boolean; types: boolean } {
  const beside = document.createElement('textarea');
  document.body.appendChild(beside);
  beside.focus();
  const asked = new CustomEvent(GO_EVENT, {
    detail: { part },
    cancelable: true,
  });
  document.querySelector('.dp')?.dispatchEvent(asked);
  const types = document.activeElement === beside;
  beside.remove();
  return { went: asked.defaultPrevented, types };
}
