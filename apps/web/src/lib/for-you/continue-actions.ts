/**
 * What Continue's menu does (Codex-4mxee.5.2, 10.6), for any look that draws
 * it: remove a piece from Continue, or mark it finished. Both are optimistic
 * in the browser's stores and roll back when the server refuses, so the card
 * leaves at once and returns on a failure, with a toast. Each says what it
 * did and offers Undo at once; Undo waits for the action to land and puts
 * back exactly what was there. One Undo on screen at a time.
 */
import {
  type ContinueUndo,
  markFinished,
  removeFromContinue,
} from '$lib/collections';
import { toast } from '$lib/components/ui/Toast';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import * as m from '$paraglide/messages';

/** What Remove says, for a look that calls the shelf something else. */
interface RemoveWords {
  done: (item: { title: string }) => string;
  failed: () => string;
  undoFailed: (item: { title: string }) => string;
}

const REMOVE: RemoveWords = {
  done: m.for_you_removed_undo,
  failed: m.for_you_remove_failed,
  undoFailed: m.for_you_undo_remove_failed,
};

/** What is acted on: a card of Continue's, or any piece and where they are in it. */
type Acted = Pick<ContinueWatchingItem, 'id' | 'title' | 'duration'> & {
  progress: Pick<
    ContinueWatchingItem['progress'],
    'positionSeconds' | 'durationSeconds' | 'updatedAt'
  >;
};

/** One place's actions: make it once, as the place is drawn. */
export function continueActions(says: RemoveWords = REMOVE) {
  let undoToastId: string | null = null;

  /**
   * Say what was done and offer its Undo at once (H shows it as the card
   * leaves). A refused action takes its toast away and says so instead.
   */
  async function offerUndo(
    pending: Promise<ContinueUndo | null>,
    words: { done: string; failed: string; undoFailed: string }
  ) {
    if (undoToastId) toast.dismiss(undoToastId);
    const shown = toast.add({
      variant: 'neutral',
      title: words.done,
      action: {
        label: m.for_you_undo(),
        onPress: () => {
          undoToastId = null;
          void pending.then(async (undo) => {
            if (undo && !(await undo())) toast.error(words.undoFailed);
          });
        },
      },
    });
    undoToastId = shown.id;
    if (!(await pending)) {
      toast.dismiss(shown.id);
      if (undoToastId === shown.id) undoToastId = null;
      toast.error(words.failed);
    }
  }

  return {
    remove(item: Pick<Acted, 'id' | 'title'>) {
      void offerUndo(removeFromContinue(item.id), {
        done: says.done({ title: item.title }),
        failed: says.failed(),
        undoFailed: says.undoFailed({ title: item.title }),
      });
    },
    finish(item: Acted) {
      const length = item.progress.durationSeconds || item.duration;
      // The card as served: what an undo puts back on the server.
      const was = {
        positionSeconds: item.progress.positionSeconds,
        durationSeconds: item.progress.durationSeconds || item.duration,
        updatedAt: item.progress.updatedAt,
      };
      void offerUndo(markFinished(item.id, length, was), {
        done: m.for_you_finished_undo({ title: item.title }),
        failed: m.for_you_finish_failed(),
        undoFailed: m.for_you_undo_finish_failed({ title: item.title }),
      });
    },
  };
}
