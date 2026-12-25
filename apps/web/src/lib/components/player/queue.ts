/**
 * Up next, from where you pressed play (Codex-4mxee.8.3; prototype H,
 * kit/player.js `queueFrom`): the cards after it in the same row, shelf or
 * list that play in the player (not readings, not portals). With nothing
 * after it there, the page's other pieces of its kind, in page order.
 *
 * Cards that can play mark their Watch or Listen with `data-play-id` and
 * register what the player needs (`offerPlayable`), so the queue is read off
 * the page as the person sees it, in its order.
 */
import type { PlayablePiece } from './global-player.svelte';

const playables = new Map<string, PlayablePiece>();

/** A card that can play is on the page (call in an effect; returns its withdrawal). */
export function offerPlayable(piece: PlayablePiece): () => void {
  playables.set(piece.id, piece);
  return () => {
    if (playables.get(piece.id) === piece) playables.delete(piece.id);
  };
}

/** What a card registered, if it is on the page. */
export function playableOf(id: string): PlayablePiece | undefined {
  return playables.get(id);
}

/** The holders a queue is read from: a row, a shelf, a list. */
const HOLDER = '[data-queue], section, ol, ul';
const MAX = 8;

/**
 * What Up next says it came from: the name the list was given
 * (`data-queue="Carry on"`), for a list whose heading stands outside it and
 * whose cards have headings of their own. Else its heading's own words,
 * without a count after them ("Continue 4").
 */
function nameOf(holder: HTMLElement): string {
  const given = holder.dataset.queue?.trim();
  if (given) return given;
  const h = holder.querySelector('h2, h3');
  const first = h?.firstChild;
  const text =
    (first?.nodeType === Node.TEXT_NODE ? first.textContent : h?.textContent) ??
    '';
  return text.trim();
}

function idsIn(root: HTMLElement | Document): string[] {
  const ids = [...root.querySelectorAll<HTMLElement>('[data-play-id]')]
    .map((el) => el.dataset.playId ?? '')
    .filter(Boolean);
  return [...new Set(ids)];
}

export interface Queue {
  pieces: PlayablePiece[];
  /** Where it came from: the row's name, or the kind's ("Watch", "Listen"). */
  from: string;
}

/** Up next for a press on `from` (the pressed Watch or Listen), playing `id`. */
export function queueFrom(
  from: HTMLElement,
  id: string,
  lookup: (id: string) => PlayablePiece | undefined = playableOf
): Queue {
  const kind = lookup(id)?.kind ?? 'video';
  const holder = from.closest<HTMLElement>(HOLDER);
  const inRow = holder ? idsIn(holder) : [];
  const at = inRow.indexOf(id);
  const after = (at >= 0 ? inRow.slice(at + 1) : [])
    .map((x) => lookup(x))
    .filter((p): p is PlayablePiece => !!p && p.id !== id);
  if (after.length > 0) {
    return {
      pieces: after.slice(0, MAX),
      from: (holder && nameOf(holder)) || kindWord(kind),
    };
  }
  const doc = from.ownerDocument ?? document;
  const same = idsIn(doc)
    .map((x) => lookup(x))
    .filter((p): p is PlayablePiece => !!p && p.id !== id && p.kind === kind);
  return { pieces: same.slice(0, MAX), from: kindWord(kind) };
}

function kindWord(kind: 'video' | 'audio'): string {
  return kind === 'audio' ? 'Listen' : 'Watch';
}
