/**
 * What a card's little menu holds: only what can be done with this one, now.
 * Read when the menu opens, so nothing is watched for a menu nobody opens.
 */

import {
  loadSavedFromServer,
  savedCollection,
  savePiece,
  unsavePiece,
} from '$lib/collections/saved';
import {
  type PieceStream,
  type PlayablePiece,
  player,
} from '$lib/components/player/global-player.svelte';
import { toast } from '$lib/components/ui/Toast';
import { continueActions } from '$lib/for-you/continue-actions';
import { freshSaved, type SavedContent } from '$lib/piece/piece-page';
import * as m from '$paraglide/messages';
import type { IconName } from '../draw/icons';
import { readOn } from '../piece/read-on';
import { offer } from '../player/offer';
import type { Kind } from '../say';
import { type Place, placeOf } from './place';

export interface Choice {
  icon: IconName;
  words: string;
  /** Somewhere to go, or something to do in the press itself. */
  href?: string;
  act?: () => void;
}

export interface ChoicesOf {
  kind: Kind;
  href: string;
  /** What Save keeps. */
  save: SavedContent;
  /** The piece as the player plays it; null for a read, or one not open to them. */
  plays: PlayablePiece | null;
  /** Open to them: only then is there anything to carry on, or to finish. */
  opens: boolean;
  /** How long it is, in seconds. */
  length: number | null;
  /** Of the list it is in, where that knows the row it was served: Carry on's two. */
  onfinish?: () => void;
  onremove?: () => void;
}

/** Every menu's own two, as For you's: done here at once, sent, and an Undo. */
const { finish, remove } = continueActions({
  done: m.drawn_removed,
  failed: m.drawn_remove_failed,
  undoFailed: m.drawn_remove_undo_failed,
});

/** More than any clock is wrong: the server takes back a finish only to a time before its own. */
const A_DAY = 86_400_000;

export function choicesOf(of: ChoicesOf): Choice[] {
  const { plays, save, href, onremove } = of;
  const all: Choice[] = [];
  const place = placeOf(save.id, save.organizationId);
  const live = !!plays && player.piece?.id === plays.id;
  // On Carry on the card itself does it.
  if (of.opens && place.begun && !onremove && !live) {
    all.push(carryOn(of, place));
  }
  if (plays && !live) {
    all.push({
      icon: 'next',
      words: m.piece_play_next(),
      act: () => playNext(plays),
    });
  }
  // No store (it is the browser's) is no Saved: the choice is left out.
  if (savedCollection) {
    const saved = savedCollection.state.has(save.id);
    all.push({
      icon: saved ? 'saved' : 'save',
      words: saved ? m.drawn_choice_unsave() : m.drawn_choice_save(),
      act: () => keep(save),
    });
  }
  const onfinish = of.onfinish ?? finishOf(of, place);
  if (onfinish) {
    all.push({ icon: 'check', words: m.drawn_choice_finish(), act: onfinish });
  }
  if (onremove) {
    all.push({ icon: 'close', words: m.drawn_choice_remove(), act: onremove });
  } else if (place.begun) {
    all.push({
      icon: 'close',
      words: m.drawn_choice_takeout(),
      act: () => remove({ id: save.id, title: save.title }),
    });
  }
  all.push({ ...ABOUT[of.kind](), href });
  return all;
}

/** What plays goes on from their place, here. A read opens at it. */
function carryOn({ plays, save, href }: ChoicesOf, { was }: Place): Choice {
  if (plays) {
    return {
      icon: 'play',
      words: m.drawn_carry_on(),
      act: () => player.start(plays),
    };
  }
  return {
    icon: 'right',
    words: m.drawn_carry_on(),
    href,
    act: () =>
      was && readOn(save.id, was.positionSeconds / was.durationSeconds),
  };
}

/**
 * "I have finished it", for any piece that is open to them and is not
 * finished. Not where its Undo could lose their place (`Place.known`), and
 * not for one with no length: nothing is in it yet.
 */
function finishOf(
  { opens, length, save }: ChoicesOf,
  { was, finished, known }: Place
): (() => void) | undefined {
  if (!opens || finished || !known || !length) return undefined;
  return () =>
    finish({
      id: save.id,
      title: save.title,
      duration: length,
      progress: was ?? {
        positionSeconds: 0,
        durationSeconds: length,
        updatedAt: new Date(Date.now() - A_DAY).toISOString(),
      },
    });
}

const ABOUT: Record<Kind, () => Pick<Choice, 'icon' | 'words'>> = {
  video: () => ({ icon: 'film', words: m.drawn_about_film() }),
  audio: () => ({ icon: 'recording', words: m.drawn_about_recording() }),
  written: () => ({ icon: 'read', words: m.drawn_about_read() }),
  article: () => ({ icon: 'read', words: m.drawn_about_read() }),
};

/**
 * Next in Up next, with an Undo: out again, or back where it stood. In the
 * press: with nothing playing it plays here, now (iOS asks for a tap).
 */
export function playNext(piece: PlayablePiece, stream?: PieceStream): void {
  const isIn = () => player.queue.some(({ id }) => id === piece.id);
  const putBack = isIn() ? player.take(piece.id) : null;
  if (!player.queueNext(piece)) {
    putBack?.();
    player.start(piece, stream && { stream });
    toast.success(m.drawn_choice_now());
    return;
  }
  offer(m.piece_plays_next(), m.for_you_undo(), () => {
    // Played since, or taken out: there is nothing to undo.
    if (!isIn()) return;
    player.take(piece.id);
    putBack?.();
  });
}

function keep(piece: SavedContent) {
  if (savedCollection?.state.has(piece.id)) {
    unsavePiece(piece.id);
    toast.success(m.drawn_choice_unsaved());
  } else {
    savePiece(piece);
    toast.success(m.drawn_choice_saved());
  }
}

/**
 * This device's Saved may be older than the server's: read once a visit, the
 * first time a menu opens. True when it was read just now.
 */
export async function savedIsFresh(): Promise<boolean> {
  return freshSaved() ? loadSavedFromServer() : false;
}
