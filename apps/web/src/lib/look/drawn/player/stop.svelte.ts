/**
 * The small player, stopped: it goes, their place is kept, and one press has
 * it back as it was, with all that waited after it, until something plays.
 */
import { player } from '$lib/components/player/global-player.svelte';
import * as m from '$paraglide/messages';
import { offer, unoffer } from './offer';

export function stop(): void {
  const { piece, stream, time, queue, from, started } = player;
  player.close();
  // It never played: there is nothing to go back to.
  if (!piece || !stream || !started) return;
  // In the press, so that a phone lets it be heard.
  offer(m.drawn_player_small_stopped(), m.drawn_carry_on(), () =>
    player.start(piece, { stream, at: time, queue, from })
  );
  const done = $effect.root(() => {
    $effect(() => {
      if (!player.started) return;
      unoffer();
      done();
    });
  });
}
