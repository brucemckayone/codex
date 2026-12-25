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
  type PlayablePiece,
  player,
} from '$lib/components/player/global-player.svelte';
import { toast } from '$lib/components/ui/Toast';
import { freshSaved, type SavedContent } from '$lib/piece/piece-page';
import * as m from '$paraglide/messages';
import type { IconName } from '../draw/icons';
import type { Kind } from '../say';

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
  /** On Carry on only. */
  onfinish?: () => void;
  onremove?: () => void;
}

export function choicesOf(of: ChoicesOf): Choice[] {
  const { plays, save, onfinish, onremove } = of;
  const all: Choice[] = [];
  if (plays && player.piece?.id !== plays.id) {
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
  if (onfinish) {
    all.push({ icon: 'check', words: m.drawn_choice_finish(), act: onfinish });
  }
  if (onremove) {
    all.push({ icon: 'close', words: m.drawn_choice_remove(), act: onremove });
  }
  all.push({ ...ABOUT[of.kind](), href: of.href });
  return all;
}

const ABOUT: Record<Kind, () => Pick<Choice, 'icon' | 'words'>> = {
  video: () => ({ icon: 'film', words: m.drawn_about_film() }),
  audio: () => ({ icon: 'recording', words: m.drawn_about_recording() }),
  written: () => ({ icon: 'read', words: m.drawn_about_read() }),
  article: () => ({ icon: 'read', words: m.drawn_about_read() }),
};

/** In the press: with nothing playing it plays here, now (iOS asks for a tap). */
function playNext(piece: PlayablePiece) {
  if (player.queueNext(piece)) {
    toast.success(m.piece_plays_next());
    return;
  }
  player.start(piece);
  toast.success(m.drawn_choice_now());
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
