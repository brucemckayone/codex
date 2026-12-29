<!--
  @component Up next: a column at the right of a computer, with the page (or
  the film) moved over for it, and a sheet on a phone. Pressing one plays it
  now, and what was before it goes; one can be moved up, and one can come out.
  It opens from any of its buttons (`player.upNext`), and there is one of it.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { flip } from 'svelte/animate';
  import { MediaQuery } from 'svelte/reactivity';
  import { fly } from 'svelte/transition';
  import { preloadData } from '$app/navigation';
  import { page } from '$app/state';
  import { type PlayablePiece, player } from '$lib/components/player/global-player.svelte';
  import { reducedMotion } from '$lib/motion/view-transition';
  import * as m from '$paraglide/messages';
  import { saidOf } from '../explore/been';
  import { been } from '../explore/been.svelte';
  import Icon from '../parts/Icon.svelte';
  import Photo from '../parts/Photo.svelte';
  import Sheet from '../parts/Sheet.svelte';
  import { step } from '../parts/step.svelte';
  import { offer } from './offer';
  import { isUnder } from './over';
  import { room } from './room.svelte';

  const mine = been(() => page.data.org?.id);
  /** What it is, or what is left of one they have begun: it goes on from there. */
  const said = ({ id, kind, line }: PlayablePiece) => saidOf(mine.where, { id, kind, what: line }).what;

  const wide = new MediaQuery('(min-width: 64rem)', false);
  const open = $derived(player.upNext && !!player.piece);
  const beside = $derived(open && wide.current);
  /** The sheet stands outside the page: it is told that the page is dark. */
  const dark = $derived(
    open && (room.is !== null || document.querySelector<HTMLElement>('.org-layout')?.dataset.ground === 'dark')
  );

  let column = $state<HTMLElement | null>(null);
  let list = $state<HTMLElement | null>(null);
  const shut = () => (player.upNext = false);

  // Back leaves the whole screen, and the page stays with it playing on. It is
  // said here because there is one of this for the whole visit: of the stages
  // there can be two (a card's sheet over a page), or for a moment none.
  // Cinema is still the page: Back leaves that as it leaves any page.
  step(
    () => room.is === 'full',
    () => room.set(null)
  );

  /** Its button, on the stage or on the small player: a browser may not have given it the focus. */
  const button = () =>
    document.querySelector<HTMLElement>(':is(.pl [data-tool="next"], .small-player[data-show] [data-pl="queue"], [data-now-playing] [data-pl="queue"])');
  $effect(() => {
    if (!beside || !column) return;
    const from = document.activeElement;
    const mine = column;
    mine.querySelector<HTMLElement>('.un__x')?.focus({ preventScroll: true });
    return () => {
      const at = document.activeElement;
      if (at && at !== document.body && !mine.contains(at)) return;
      const back = from instanceof HTMLElement && from !== document.body && from.isConnected ? from : button();
      back?.focus({ preventScroll: true });
    };
  });

  // Its page is fetched while it is announced: it is there as it begins.
  $effect(() => {
    if (player.coming && player.big) preloadData(player.coming.href).catch(() => {});
  });
  // Between two pages the whole screen waits for the next one's film. It does
  // not come where that is refused, where its page failed, or on another page.
  $effect(() => {
    const { waits } = room;
    const { url, error } = page;
    if (waits && url && (player.refusal || error || location.pathname !== waits)) room.set(null);
  });

  function onkeydowncapture(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !beside || event.defaultPrevented) return;
    // What is over it goes first; the room it stands in, last.
    if (isUnder(column)) return;
    event.preventDefault();
    shut();
  }

  function play(id: string) {
    if (!wide.current) shut();
    player.jump(id);
  }

  /** The row that had the focus is somewhere else now, or gone. */
  async function toRow(find: (rows: HTMLElement) => HTMLElement | null | undefined) {
    await tick();
    const to = (list && find(list)) ?? column?.querySelector<HTMLElement>('.un__x');
    to?.focus({ preventScroll: true });
  }
  function up(id: string) {
    player.up(id);
    const its = (what: string) => `[data-${what}="${CSS.escape(id)}"]`;
    void toRow((rows) => rows.querySelector<HTMLElement>(its('up')) ?? rows.querySelector<HTMLElement>(its('take')));
  }
  function take(id: string, title: string) {
    const at = player.queue.findIndex((one) => one.id === id);
    offer(m.drawn_player_next_out({ title }), m.for_you_undo(), player.take(id));
    void toRow((rows) => {
      const left = rows.querySelectorAll<HTMLElement>('[data-take]');
      return left[Math.min(at, left.length - 1)];
    });
  }
</script>

<svelte:window {onkeydowncapture} />

{#snippet what()}
  <div class="un__w" bind:this={list}>
    {#if player.queue.length > 0}
      {#if player.from}<p class="un__f">{m.drawn_player_next_from({ name: player.from })}</p>{/if}
      <ol class="un__l">
        {#each player.queue as next, i (next.id)}
          <li class="un__i" animate:flip={{ duration: reducedMotion() ? 0 : 260 }}>
            <button type="button" class="un__a" onclick={() => play(next.id)}>
              <Photo class="un__p" src={next.poster} kind={next.kind} sizes="5rem" />
              <span><b>{next.title}</b>{said(next)}</span>
            </button>
            {#if i > 0}
              <button type="button" class="un__o" data-up={next.id} aria-label={m.drawn_player_next_up({ title: next.title })} onclick={() => up(next.id)}><Icon name="up" /></button>
            {/if}
            <button type="button" class="un__o" data-take={next.id} aria-label={m.drawn_player_next_take({ title: next.title })} onclick={() => take(next.id, next.title)}><Icon name="close" /></button>
          </li>
        {/each}
      </ol>
    {:else}
      <p class="un__n">{m.drawn_player_next_none()}</p>
      <p class="un__n">{m.drawn_player_next_how()}</p>
    {/if}
  </div>
{/snippet}

{#if beside}
  <aside class="un" class:in-dark={room.is !== null} aria-label={m.drawn_player_next()} data-over-room bind:this={column} transition:fly={{ x: 48, duration: reducedMotion() ? 0 : 260 }}>
    <button type="button" class="un__x" aria-label={m.drawn_player_next_shut()} onclick={shut}><Icon name="close" /></button>
    <div class="un__in">
      <h2>{m.drawn_player_next()}</h2>
      {@render what()}
    </div>
  </aside>
{/if}
<Sheet bind:open={() => open && !wide.current, (is) => is || shut()} title={m.drawn_player_next()} {dark}>{@render what()}</Sheet>
