<!--
  @component What plays, in the dock of a phone or the bar of a computer: one
  row, with the mark a recording draws, or a film's picture in a ring of how
  far it has got. Held and drawn out, it is the small player again.

    bar    the bar at the foot of a computer, after the page's own parts
    slot   on a phone's dock, on glass; drawn in, it stands between its ends
    seg    beside Explore's kinds on a phone: its picture and play
-->
<script lang="ts" module>
  import { arc } from '../draw/pen';

  /** Drawn once round, from the top. */
  const RING = `M${arc(50, 50, 46, 0, 1, { seed: 5, wobble: 0.012, n: 48 })
    .map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`)
    .join('L')}`;
</script>

<script lang="ts">
  import { player } from '$lib/components/player/global-player.svelte';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';
  import { ownPicture } from '../parts/own-picture';
  import Icon from '../parts/Icon.svelte';
  import Coming from './Coming.svelte';
  import Handles from './Handles.svelte';
  import { saying } from './saying';
  import Spun from './Spun.svelte';

  interface Props {
    variant: 'seg' | 'slot' | 'bar';
    /** The dock is drawn in: its picture, its words and play. */
    compact?: boolean;
  }

  const { variant, compact = false }: Props = $props();

  const far = $derived(player.duration > 0 ? Math.min(1, player.time / player.duration) : 0);

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'ArrowUp') return;
    event.preventDefault();
    player.spot = 'br';
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.small-player[data-show] .small__a')?.focus());
  }
</script>

{#each player.piece ? [player.piece] : [] as piece (piece.id)}
  <!-- What it says while the next one waits is the next one's. -->
  {@const next = player.coming}
  {@const of = variant === 'seg' && next ? next : piece}
  <div class="now now--{variant}" data-now-playing data-compact={compact ? '' : undefined} data-coming={next ? '' : undefined}>
    {#if variant === 'slot'}<i class="now__ink" aria-hidden="true"></i>{/if}
    {#if next && variant !== 'seg'}
      <Coming {next} />
    {:else}
      <a class="small__a" href={piece.href} data-pl="open" draggable="false" aria-label={m.drawn_player_small_open({ title: piece.title })} {onkeydown}>
        <span class="now__p" data-pl-pic data-kind={of.kind}>
          {#if of.kind === 'audio'}<Spun at={next ? 0 : far} />{:else}
            {#each of.poster ? [getThumbnailUrl(of.poster, 'sm')] : [] as src (src)}
              <img {src} {@attach ownPicture(src)} alt="" draggable="false" />
            {:else}<i><Icon name="film" /></i>{/each}
            <svg viewBox="0 0 100 100" aria-hidden="true"><path d={RING} /><path class="on" d={RING} pathLength="1" style:stroke-dasharray="{next ? 0 : far} 2" data-none={far < 0.004 || next ? '' : undefined} /></svg>
          {/if}
        </span>
        {#if variant !== 'seg'}<span class="now__w"><b>{piece.title}</b><small>{saying()}</small></span>{/if}
      </a>
      {#if next}
        <button type="button" data-pl-ctl aria-label="{m.drawn_player_coming({ title: next.title })}. {m.drawn_player_play_now()}" onclick={() => player.goOn()}><Icon name="play" /></button>
        <button type="button" data-pl-ctl aria-label={m.drawn_inside_stay()} onclick={() => player.stay()}><Icon name="close" /></button>
      {:else}
        <Handles alone={variant === 'seg' || compact} />
      {/if}
    {/if}
  </div>
{/each}
