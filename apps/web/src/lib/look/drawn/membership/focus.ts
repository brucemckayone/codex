/**
 * Where the focus goes when what was pressed is gone: to the name of the part
 * it was in, or to the button that opened it. After the page has changed.
 */
import { tick } from 'svelte';

export async function focusOn(
  id: string,
  { into = false }: { into?: boolean } = {}
): Promise<void> {
  await tick();
  const el = document.getElementById(id);
  if (!el) return;
  el.focus({ preventScroll: true });
  if (into) el.scrollIntoView({ block: 'center', behavior: 'instant' });
  else el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
}
