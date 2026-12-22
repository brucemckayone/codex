<!--
  @component PieceActions

  The piece page's one row of actions (Codex-4mxee.9.2; prototype H,
  kit/piece.js `.pc-icons`): icons with their names. Play itself is on the
  picture, so the row is what else you can do.

  - Save: into your Saved (epic 3.2's store, optimistic), and out again.
  - Play next: with something else playing, this goes first in Up next ("It
    plays next."); with nothing playing, it plays here, now.
  - Preview, when it is locked and has one: the 30-second preview, on the
    picture.
  - Share: the piece's address, copied ("Link copied.").
-->
<script lang="ts">
  import type { SavedItem } from '@codex/access';
  import { onMount } from 'svelte';
  import { useLiveQuery } from '$lib/collections';
  import { loadSavedFromServer, savePiece, savedCollection, unsavePiece } from '$lib/collections/saved';
  import type { PieceStream, PlayablePiece } from '$lib/components/player/global-player.svelte';
  import { player } from '$lib/components/player/global-player.svelte';
  import {
    BookmarkFilledIcon,
    BookmarkIcon,
    EyeIcon,
    ListPlusIcon,
    ShareIcon,
  } from '$lib/components/ui/Icon';
  import { toast } from '$lib/components/ui/Toast';
  import { freshSaved } from '$lib/piece/piece-page';
  import * as m from '$paraglide/messages';

  interface Props {
    /** What Save keeps (a card's fields); null where there is no Saved (signed out). */
    save: SavedItem['content'] | null;
    /** The piece as the player plays it, when it is open to you and plays. */
    playable: { piece: PlayablePiece; stream: PieceStream } | null;
    /** Locked, with a preview: the Preview action starts it. */
    onpreview?: () => void;
    /** The address Share copies. */
    shareUrl: string;
  }

  const { save, playable, onpreview, shareUrl }: Props = $props();

  // The store is the browser's (none on the server): read live where it is.
  const store = savedCollection;
  const savedQuery = store
    ? useLiveQuery((q) => q.from({ saved: store }), undefined, { ssrData: [] as SavedItem[] })
    : null;
  const saved = $derived(
    !!save && ((savedQuery?.data ?? []) as SavedItem[]).some((s) => s.content.id === save.id)
  );

  // This device's Saved may be older than the server's (saved elsewhere):
  // read it once a visit, so the button says what is true.
  onMount(() => {
    if (save && freshSaved()) void loadSavedFromServer();
  });

  /** This piece is the one playing (Play next has nothing to do). */
  const live = $derived(
    !!playable && player.piece?.id === playable.piece.id && (player.started || player.loading)
  );

  function toggleSave() {
    if (!save) return;
    if (saved) unsavePiece(save.id);
    else savePiece(save);
  }

  function playNext() {
    if (!playable) return;
    // Inside the tap: with nothing else playing it plays here, now.
    if (player.queueNext(playable.piece)) toast.success(m.piece_plays_next());
    else player.start(playable.piece, { stream: playable.stream });
  }

  /** Copied where the clipboard API is missing (a page not served securely). */
  function copyByHand(text: string): boolean {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    // The only copy a page outside a secure context has.
    const done = document.execCommand('copy');
    field.remove();
    return done;
  }

  async function share() {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(shareUrl);
      else if (!copyByHand(shareUrl)) throw new Error('not copied');
      toast.success(m.piece_link_copied());
    } catch {
      toast.error(m.piece_link_not_copied());
    }
  }
</script>

<div class="piece-actions" role="group" aria-label={m.piece_actions()}>
  {#if save}
    <button type="button" class="piece-actions__btn" data-pc="save" aria-pressed={saved} onclick={toggleSave}>
      {#if saved}<BookmarkFilledIcon />{:else}<BookmarkIcon />{/if}
      <span>{saved ? m.piece_saved() : m.piece_save()}</span>
    </button>
  {/if}
  {#if playable && !live}
    <button type="button" class="piece-actions__btn" data-pc="next" onclick={playNext}>
      <ListPlusIcon /><span>{m.piece_play_next()}</span>
    </button>
  {/if}
  {#if onpreview}
    <button type="button" class="piece-actions__btn" data-pc="preview" onclick={onpreview}>
      <EyeIcon /><span>{m.piece_preview()}</span>
    </button>
  {/if}
  <button type="button" class="piece-actions__btn" data-pc="share" onclick={share}>
    <ShareIcon /><span>{m.piece_share()}</span>
  </button>
</div>

<style>
  /* H's .pc-icons: equal tiles on a phone; from 40rem of page, each its own width, from the start. */
  .piece-actions {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: var(--space-2);
  }

  @container pc (min-width: 40rem) {
    .piece-actions {
      grid-auto-columns: minmax(7rem, max-content);
      justify-content: start;
    }
  }

  .piece-actions__btn {
    display: grid;
    justify-items: center;
    gap: var(--space-1);
    min-inline-size: 0;
    padding: var(--space-3) var(--space-1);
    border: 0;
    border-radius: max(var(--radius-lg), var(--space-3));
    background: var(--color-surface-secondary);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    cursor: pointer;
  }

  .piece-actions__btn :global(svg) {
    inline-size: var(--space-6);
    block-size: var(--space-6);
  }

  .piece-actions__btn:hover {
    background: color-mix(in oklab, var(--color-text) 8%, var(--color-surface-secondary));
  }

  .piece-actions__btn[aria-pressed='true'] {
    color: var(--color-link);
  }

  .piece-actions__btn:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }
</style>
