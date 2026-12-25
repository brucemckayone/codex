<!--
  @component What else can be done with a piece: keep it in Saved, play it
  next, send it to somebody. Only what can be done with this one, now.
-->
<script lang="ts">
  import type { SavedItem } from '@codex/access';
  import { onMount } from 'svelte';
  import { useLiveQuery } from '$lib/collections';
  import { loadSavedFromServer, savedCollection, savePiece, unsavePiece } from '$lib/collections/saved';
  import { type PieceStream, type PlayablePiece, player } from '$lib/components/player/global-player.svelte';
  import { toast } from '$lib/components/ui/Toast';
  import { freshSaved, type SavedContent } from '$lib/piece/piece-page';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import { share } from './share';

  interface Props {
    title: string;
    /** The page's own address. */
    url: string;
    /** What Save keeps; null where there is no Saved. */
    save: SavedContent | null;
    /** What the player needs of it, when it is open and plays. */
    plays: { piece: PlayablePiece; stream: PieceStream } | null;
  }

  const { title, url, save, plays }: Props = $props();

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
    if (!plays) return;
    // In the press: with nothing else playing it plays here, now.
    if (player.queueNext(plays.piece)) toast.success(m.piece_plays_next());
    else player.start(plays.piece, { stream: plays.stream });
  }
  async function send() {
    const how = await share({ title, url });
    if (how === 'copied') toast.success(m.piece_link_copied());
    if (how === 'failed') toast.error(m.piece_link_not_copied());
  }
</script>

<div class="pc-do" role="group" aria-label={m.drawn_piece_do()}>
  {#if save}
    <button type="button" aria-pressed={saved} onclick={keep}><Icon name={saved ? 'saved' : 'save'} />{saved ? m.piece_saved() : m.piece_save()}</button>
  {/if}
  {#if plays && !live}
    <button type="button" onclick={next}><Icon name="next" />{m.piece_play_next()}</button>
  {/if}
  <button type="button" onclick={send}><Icon name="share" />{m.piece_share()}</button>
</div>
