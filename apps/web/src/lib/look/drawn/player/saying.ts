/**
 * What the small player says of what plays, in one short line: why it will
 * not play, when it stops, or how long is left.
 */
import { player } from '$lib/components/player/global-player.svelte';
import { refusalWord } from '$lib/components/player/refusal';
import { clock } from '$lib/utils/format';
import * as m from '$paraglide/messages';

/**
 * It does not play, in words; null while it does, or may. In few, whatever
 * went wrong: its buttons stand under them. Its page says all of it.
 */
export function wrong(): string | null {
  const why = player.refusal ?? (player.face?.failed ? 'failed' : null);
  return why && refusalWord(why);
}

export function saying(): string {
  const why = wrong();
  if (why) return why;
  if (player.loading) return m.drawn_player_loading();
  if (player.slept) return m.drawn_player_small_slept();
  if (player.ended) return m.drawn_player_finished();
  const stops = player.paused ? null : player.sleepLeft;
  if (stops !== null) {
    return stops > 90
      ? m.drawn_player_small_min({ n: String(Math.ceil(stops / 60)) })
      : m.drawn_player_small_sec({ n: String(Math.ceil(stops)) });
  }
  if (player.duration > 0) {
    return m.drawn_player_left({
      time: clock(Math.max(0, player.duration - player.time)),
    });
  }
  return player.paused
    ? m.drawn_player_small_paused()
    : m.drawn_player_small_playing();
}
