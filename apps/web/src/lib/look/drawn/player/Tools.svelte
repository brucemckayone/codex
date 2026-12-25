<!--
  @component What a good player has, small and out of the way: sound, speed,
  the picture, the sleep timer, what waits to play, cinema, the full screen.
  A film's stand at the end of its controls, a recording's in a row of their own.
-->
<script lang="ts">
  import { AUTO_PICTURE } from '$lib/components/player/face';
  import { player, type PlayKind, type Sleep } from '$lib/components/player/global-player.svelte';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Choice from './Choice.svelte';
  import Group from './Group.svelte';
  import Loud from './Loud.svelte';
  import { type Room, room } from './room.svelte';

  interface Props {
    kind: PlayKind;
    /** Opens what waits to play; left out where nothing can. */
    onnext?: (button: HTMLElement) => void;
    nextOpen?: boolean;
  }

  const { kind, onnext, nextOpen = false }: Props = $props();

  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2].map((is) => ({ is, words: `${is}×` }));
  const SLEEPS: { is: Sleep; words: string }[] = [
    { is: 'off', words: m.drawn_player_sleep_off() },
    { is: '15', words: m.drawn_player_sleep_15() },
    { is: '30', words: m.drawn_player_sleep_30() },
    { is: 'end', words: m.drawn_player_sleep_end() },
  ];

  const fast = $derived(player.rate !== 1);
  const speedLabel = $derived(fast ? m.drawn_player_speed_is({ rate: String(player.rate) }) : m.drawn_player_speed_normal());
  const pictures = $derived([
    { is: AUTO_PICTURE, words: m.drawn_player_picture_auto() },
    ...(player.face?.pictures ?? []).map(({ label, level }) => ({ is: level, words: label })),
  ]);
  const picture = $derived(player.face?.picture ?? AUTO_PICTURE);

  const left = $derived.by(() => {
    if (player.sleep === 'end') return m.drawn_player_sleep_at_end();
    const seconds = player.sleepLeft;
    if (seconds === null) return m.drawn_player_sleep();
    return seconds > 90
      ? m.drawn_player_sleep_min({ n: String(Math.ceil(seconds / 60)) })
      : m.drawn_player_sleep_sec({ n: String(Math.ceil(seconds)) });
  });
  const waiting = $derived(player.queue.length);
  const nextLabel = $derived(waiting ? m.drawn_player_next_n({ n: String(waiting) }) : m.drawn_player_next());
  const roomLabel = (what: Room) =>
    what === 'cinema'
      ? room.is === 'cinema' ? m.drawn_player_cinema_off() : m.drawn_player_cinema()
      : room.is === 'full' ? m.drawn_player_full_off() : m.drawn_player_full();
</script>

{#snippet speeds()}<Group name={m.drawn_player_speed()} of={SPEEDS} now={player.rate} onpick={(is) => player.setRate(is)} />{/snippet}
{#snippet into(what: Room)}
  <button type="button" data-tool={what} aria-label={roomLabel(what)} title={roomLabel(what)} aria-pressed={room.is === what} onclick={() => room.toggle(what)}>
    <Icon name={room.is === what ? `${what}Off` : what} />
  </button>
{/snippet}

<Loud />
{#if kind === 'audio'}
  <Choice tool="speed" label={speedLabel} title={m.drawn_player_speed()} set={fast} below>
    {#snippet button()}<b>{player.rate}×</b>{/snippet}
    {@render speeds()}
  </Choice>
  <Choice tool="sleep" label="{m.drawn_player_sleep_timer()}: {player.sleep === 'off' ? m.drawn_player_sleep_off() : left}" title={m.drawn_player_sleep_timer()} set={player.sleep !== 'off'} below>
    {#snippet button()}<Icon name="moon" /><b>{left}</b>{/snippet}
    <Group name={m.drawn_player_sleep_timer()} of={SLEEPS} now={player.sleep} onpick={(is) => player.setSleep(is)} />
    <p class="ch__n">{m.drawn_player_sleep_say()}</p>
  </Choice>
{:else}
  <Choice tool="tune" label="{m.drawn_player_tune()}. {speedLabel}" title={m.drawn_player_tune()} set={fast || picture !== AUTO_PICTURE}>
    {#snippet button()}<Icon name="tune" />{/snippet}
    {@render speeds()}
    {#if pictures.length > 1}
      <Group name={m.drawn_player_picture()} of={pictures} now={picture} onpick={(is) => player.face?.setPicture(is)} />
    {/if}
  </Choice>
{/if}
{#if onnext}
  <button type="button" data-tool="next" aria-label={nextLabel} title={nextLabel} aria-haspopup="dialog" aria-expanded={nextOpen} onclick={(event) => onnext(event.currentTarget)}>
    <Icon name="list" /><b>{kind === 'audio' ? m.drawn_player_next() : ''}{waiting ? ` ${waiting}` : ''}</b>
  </button>
{/if}
{#if kind === 'video'}{@render into('cinema')}{/if}
{@render into('full')}
