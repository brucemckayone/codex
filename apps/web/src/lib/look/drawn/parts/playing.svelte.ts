/**
 * A card or a line that plays where you are, in the frame's one player. The
 * press hands the player the piece and, for Up next, the ones after it in
 * the same row (`queueFrom` reads them off the page by `data-play-id`).
 *
 * Call it while the component is made: the player's host is a context.
 */
import {
  hasPlayerHost,
  type PlayablePiece,
  player,
} from '$lib/components/player/global-player.svelte';
import { offerPlayable, queueFrom } from '$lib/components/player/queue';

export function playsHere(piece: () => PlayablePiece | null) {
  const hosted = hasPlayerHost();
  const playable = $derived(hosted ? piece() : null);
  const live = $derived(!!playable && player.piece?.id === playable.id);

  // On the page, for the Up next of a card pressed before it.
  $effect(() => {
    if (playable) return offerPlayable(playable);
  });

  return {
    /** What marks it for Up next, or undefined when it does not play here. */
    get id() {
      return playable?.id;
    },
    /** It is the piece in the player. */
    get live() {
      return live;
    },
    get playing() {
      return live && !player.paused;
    },
    /**
     * In the press, with nothing awaited before it (iOS lets an element play
     * only from a tap). The one that is playing pauses instead. False when it
     * does not play here, so the link goes where it says.
     */
    press(event: MouseEvent): boolean {
      if (
        !playable ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return false;
      }
      event.preventDefault();
      if (live && player.started) {
        player.toggle();
        return true;
      }
      const from = event.currentTarget as HTMLElement;
      const queue = queueFrom(from, playable.id);
      player.start(playable, { queue: queue.pieces, from: queue.from });
      return true;
    },
  };
}
