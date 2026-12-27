<!--
  @component What else can be done with a piece: keep it in Saved, play it
  next (or, once it plays, from its beginning), send it to somebody. Only what
  can be done with this one, now.
-->
<script lang="ts">
  import type { SavedItem } from '@codex/access';
  import { onMount } from 'svelte';
  import { useLiveQuery } from '$lib/collections';
  import { loadSavedFromServer, savedCollection, savePiece, unsavePiece } from '$lib/collections/saved';
  import { type PieceStream, type PlayablePiece, player } from '$lib/components/player/global-player.svelte';
  import { freshSaved, type SavedContent } from '$lib/piece/piece-page';
  import * as m from '$paraglide/messages';
  import { playNext } from '../parts/choices';
  import Icon from '../parts/Icon.svelte';
  import ShareButton from '../share/ShareButton.svelte';
  import type { Shared } from '../share/shared';

  interface Props {
    /** What the share drawer needs of it, asked for as it is pressed. */
    shared: () => Shared;
    /** What Save keeps; null where there is no Saved. */
    save: SavedContent | null;
    /** What the player needs of it, when it is open and plays. */
    plays: { piece: PlayablePiece; stream: PieceStream } | null;
  }

  const { shared, save, plays }: Props = $props();

  // The store is the browser's: there is none on the server.
  const store = savedCollection;
  const kept = store
    ? useLiveQuery((q) => q.from({ saved: store }), undefined, { ssrData: [] as SavedItem[] })
    : null;
  const saved = $derived(!!save && ((kept?.data ?? []) as SavedItem[]).some((one) => one.content.id === save.id));
  // Saved elsewhere since: read once a visit, so the button says what is true.
  onMount(() => {
    if (save && freshSaved()) void loadSavedFromServer();
  });

  const live = $derived(!!plays && player.piece?.id === plays.piece.id && (player.started || player.loading));

  function keep() {
    if (!save) return;
    if (saved) unsavePiece(save.id);
    else savePiece(save);
  }
  function next() {
    // In the press: with nothing else playing it plays here, now.
    if (plays) playNext(plays.piece, plays.stream);
  }
  function again() {
    if (plays) player.start(plays.piece, { stream: plays.stream, at: 0 });
  }
</script>

<div class="pc-do" role="group" aria-label={m.drawn_piece_do()}>
  {#if save}
    <button type="button" aria-pressed={saved} onclick={keep}><Icon name={saved ? 'saved' : 'save'} />{saved ? m.piece_saved() : m.piece_save()}</button>
  {/if}
  <!-- In one place, the one or the other, as wide as the longer: Share stays where it is. -->
  {#if plays && !live}
    <button type="button" onclick={next}><Icon name="next" /><span class="pc-or" data-or={m.drawn_step_start_again()}>{m.piece_play_next()}</span></button>
  {:else if plays}
    <button type="button" onclick={again}><Icon name="left" /><span class="pc-or" data-or={m.piece_play_next()}>{m.drawn_step_start_again()}</span></button>
  {/if}
  <ShareButton {shared}><Icon name="share" />{m.piece_share()}</ShareButton>
</div>
