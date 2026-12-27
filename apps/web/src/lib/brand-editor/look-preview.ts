/**
 * The framed preview tries on the look being chosen, before it is saved.
 *
 * Colours and fonts reach the frame as custom properties, so they show at
 * once. A look decides which page is drawn, and that is settled in the page's
 * load (`$lib/look/shown`), so the frame names the look it wants and has those
 * loads run again. They are universal loads: nothing is asked of the server.
 */
import { invalidate } from '$app/navigation';
import { lookIn, lookOf } from '$lib/look/look';
import { LOOK_PREVIEW, previewLook, setPreviewLook } from '$lib/look/preview';
import { brandEditor } from './brand-editor-store.svelte';
import { injectBrandVars } from './css-injection';

/**
 * Draw `org`'s page in the look the draft holds. Every edit of the brand comes
 * through here, a slider's too, so the page is drawn again only when the look
 * is not the one on show.
 */
export async function tryLook(
  org: Parameters<typeof lookOf>[0],
  pending: Readonly<Record<string, string | null>> | null | undefined
): Promise<void> {
  const saved = lookOf(org);
  const asked = lookIn(org?.slug, pending);
  if (asked === (previewLook() ?? saved)) return;
  setPreviewLook(asked === saved ? null : asked);
  await invalidate(LOOK_PREVIEW);
}

/**
 * Keep the draft's brand on the framed page, or off it, as its look changes.
 * The brand is written as the draft changes, but the page changes look a
 * moment later, once its loads have run, and nothing would write it again
 * until the next edit. The page says when it has: its layout's `data-look`.
 */
export function followLook(): () => void {
  const layout = document.querySelector('.org-layout');
  if (!layout) return () => {};
  const observer = new MutationObserver(() => {
    if (brandEditor.pending) injectBrandVars(brandEditor.pending);
  });
  observer.observe(layout, { attributeFilter: ['data-look'] });
  return () => observer.disconnect();
}
