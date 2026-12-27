<!--
  @component What stands on the small player where it floats: a film is its
  own picture, a recording the mark it draws, on the dark. The film itself is
  the layout's, under this. A press on it goes back to its page.
-->
<script lang="ts">
  import { type PlayablePiece, player } from '$lib/components/player/global-player.svelte';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';
  import { ownPicture } from '../parts/own-picture';
  import Coming from './Coming.svelte';
  import Handles from './Handles.svelte';
  import { saying, wrong } from './saying';
  import Spun from './Spun.svelte';

  const { piece }: { piece: PlayablePiece } = $props();

  const far = $derived(player.duration > 0 ? Math.min(1, player.time / player.duration) : 0);
  /** Until the film has a picture of its own, its still stands there. */
  let shown = $state(false);
  $effect(() => {
    if (player.started && !player.face?.waiting) shown = true;
  });
  const still = $derived(piece.kind === 'video' && piece.poster ? getThumbnailUrl(piece.poster, 'sm') : null);
  const why = $derived(wrong());
</script>

{#each still ? [still] : [] as src (src)}
  <img class="small__i ink-edge" {src} {@attach ownPicture(src)} alt="" data-gone={shown ? '' : undefined} />
{/each}
<a class="small__a" href={piece.href} draggable="false" aria-label={m.drawn_player_small_open({ title: piece.title })}>
  {#if piece.kind === 'audio'}<Spun at={far} />{/if}
  <span class="hid"><b>{piece.title}</b> {saying()}</span>
</a>
{#if why}<p class="small__bad" role="alert">{why}</p>{/if}
{#each player.coming ? [player.coming] : [] as next (next.id)}
  <Coming {next} />
{:else}
  <div class="small__o"><Handles /></div>
{/each}
