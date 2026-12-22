/**
 * A portal page that takes the whole screen (the sales page, the inside).
 * What it covers is out of reach while it is open, so Tab never leaves it
 * (H): every sibling up the tree from `root` is made inert. The app's own
 * moving background stands still under it (`shaderTone.hold()`): it is
 * covered. `<html>` carries the page's `mark` for its styles. A key handler,
 * if given, listens in the capture phase, so it is heard before the frame's
 * own (which listen on window as the event bubbles).
 *
 * Returns the restore: the mark comes off, each sibling it made inert is let
 * go, the background moves again, and the keys go back.
 */
import { shaderTone } from '$lib/components/ui/ShaderHero/shader-tone';

export function takeOverPage(
  root: Element | null | undefined,
  options: { mark: string; onKey?: (event: KeyboardEvent) => void }
): () => void {
  const { mark, onKey } = options;
  const html = document.documentElement;
  html.setAttribute(mark, '');
  const inerted: Element[] = [];
  for (
    let el: Element | null = root ?? null;
    el && el !== document.body;
    el = el.parentElement
  ) {
    for (const sibling of el.parentElement?.children ?? []) {
      if (
        sibling === el ||
        sibling.hasAttribute('inert') ||
        sibling.matches('script, style, link')
      )
        continue;
      sibling.setAttribute('inert', '');
      inerted.push(sibling);
    }
  }
  const letGo = shaderTone.hold();
  if (onKey) addEventListener('keydown', onKey, true);
  return () => {
    html.removeAttribute(mark);
    for (const el of inerted) el.removeAttribute('inert');
    letGo();
    if (onKey) removeEventListener('keydown', onKey, true);
  };
}
