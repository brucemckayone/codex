<!--
  @component When something ends: its line runs round once and closes into the
  mark, and what comes next is there. With something in Up next, that begins
  by itself in a few seconds, with a way to stay. With nothing after it at all,
  it says where it is kept. A read ends the same way, with nothing that plays.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { NEXT_MS, player } from '$lib/components/player/global-player.svelte';
  import * as m from '$paraglide/messages';
  import { MARK } from '../draw/mark';
  import Line from '../parts/Line.svelte';
  import type { Start } from './start';

  interface Props {
    /** What would be good after it, where nothing waits to play. */
    after: Start['after'];
    /** The page has its own finish: only what it says comes after is offered. */
    leads?: boolean;
    /** A recording draws its own mark. */
    mark?: boolean;
    /** From its start again. Without one it was read: nothing played, and what waits to play is not its next. */
    onagain?: () => void;
  }

  const { after, leads = false, mark = false, onagain }: Props = $props();

  const path = MARK.map((line) => {
    let d = 'M';
    for (let i = 0; i < line.length; i += 2) d += `${i ? 'L' : ''}${line[i]} ${line[i + 1]}`;
    return d;
  });
  const coming = $derived(onagain ? player.coming : null);
  const next = $derived(leads || !onagain ? null : (player.queue[0] ?? null));
  /** Whatever somebody finishes is in their library. A stranger has none, and a portal has its own finish. */
  const kept = $derived(!leads && !!page.data.user);
</script>

<div class="fin" class:fin--now={coming} role="status">
  {#if mark}
    <svg class="fin__m" viewBox="-100 -100 200 200" aria-hidden="true">{#each path as d, i (i)}<path {d} pathLength="1" />{/each}</svg>
  {/if}
  <div class="fin__w">
    <b>{m.drawn_player_finished()}</b>
    {#each coming ? [coming] : [] as one (one.id)}
      <div class="fin__n" style:--wait="{NEXT_MS}ms"><span>{m.drawn_player_coming({ title: one.title })}</span><Line at={0} /></div>
      <div class="fin__b">
        <button type="button" class="dr-btn" onclick={() => player.goOn()}>{m.drawn_player_play_now()}</button>
        <button type="button" onclick={() => player.stay()}>{m.drawn_inside_stay()}</button>
      </div>
    {:else}
      <div class="fin__b">
        {#each next ? [next] : [] as one (one.id)}
          <button type="button" onclick={() => player.goOn()}>{m.drawn_player_coming({ title: one.title })}</button>
        {:else}
          {#each after ? [after] : [] as one}<a href={one.href}>{one.words}</a>{:else}{#if kept}<a href="/library">{m.drawn_player_in_library()}</a>{/if}{/each}
        {/each}
        {#if onagain}<button type="button" onclick={onagain}>{m.drawn_step_play_again()}</button>{/if}
      </div>
    {/each}
  </div>
</div>
