<!--
  @component UpNextPanel

  Up next, opened from the action bar's Now playing (Codex-4mxee.8.3;
  prototype H, kit/player.js `queueHtml` in the side panel): Now playing,
  then what comes after it. From 1280 it is the side panel's column at the
  window's right edge (the page moves aside for it where it has no panel of
  its own); from 1024 to 1279 a sheet over the page. Escape or Close shuts
  it and hands the focus back to Up next.
-->
<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { XIcon } from '$lib/components/ui/Icon';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { player } from './global-player.svelte';
  import UpNextList from './UpNextList.svelte';

  const roomy = new MediaQuery('(min-width: 80rem)');
  let dialog = $state<HTMLDialogElement | null>(null);

  // Open as the side column (1280 up, the page stays live) or a modal sheet.
  $effect(() => {
    const el = dialog;
    if (!el) return;
    if (el.open) el.close();
    if (roomy.current) el.show();
    else el.showModal();
    el.querySelector<HTMLElement>('.un-panel__x')?.focus();
    return () => {
      if (el.open) el.close();
    };
  });

  function shut() {
    player.upNext = false;
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('.action-bar [data-pl="queue"]')?.focus();
    });
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      shut();
    }
  }
</script>

{#each player.piece ? [player.piece] : [] as piece (piece.id)}
  {@const art = piece.poster ? getThumbnailUrl(piece.poster, 'sm') : null}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <dialog
    bind:this={dialog}
    class="un-panel"
    data-side={roomy.current ? '' : undefined}
    aria-labelledby="unPanelNow"
    onkeydown={onKey}
    oncancel={(e) => {
      e.preventDefault();
      shut();
    }}
    onclick={(e) => {
      // A press on the sheet's backdrop (the dialog itself, not its inside).
      if (e.target === e.currentTarget && !roomy.current) shut();
    }}
  >
    <div class="un-panel__in">
      <button type="button" class="un-panel__x" aria-label="Close Up next" onclick={shut}>
        <XIcon />
      </button>
      <p class="un-panel__over" id="unPanelNow">Now playing</p>
      <div class="un-panel__now">
        {#if art}<img src={art} alt="" />{:else}<span class="un-panel__blank"></span>{/if}
        <span class="un-panel__words"><b>{piece.title}</b><span>{piece.line}</span></span>
      </div>
      <UpNextList headingId="unPanelUp" />
    </div>
  </dialog>
{/each}

<style>
  .un-panel {
    position: fixed;
    inset-block: 0;
    inset-inline: auto 0;
    z-index: calc(var(--z-fixed) + 1);
    inline-size: min(var(--container-drawer), 100%);
    max-inline-size: none;
    block-size: 100dvh;
    max-block-size: none;
    margin: 0;
    padding: 0;
    border: 0;
    border-inline-start: var(--border-width) var(--border-style) var(--color-border);
    background: var(--color-surface);
    color: var(--color-text);
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  /* The sheet (1024 to 1279) dims the page under it. */
  .un-panel::backdrop {
    background: color-mix(in oklab, var(--color-text) 40%, transparent);
  }

  .un-panel__in {
    position: relative;
    display: grid;
    gap: var(--space-4);
    align-content: start;
    padding: calc(var(--space-12) + var(--space-2)) var(--space-5) var(--space-6);
  }

  .un-panel__x {
    position: absolute;
    inset-block-start: var(--space-3);
    inset-inline-end: var(--space-3);
    display: grid;
    place-items: center;
    inline-size: var(--space-10);
    block-size: var(--space-10);
    padding: 0;
    border: 0;
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text);
    cursor: pointer;
  }

  .un-panel__x :global(svg) {
    inline-size: var(--space-5);
    block-size: var(--space-5);
  }

  .un-panel__x:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  .un-panel__over {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .un-panel__now {
    display: grid;
    grid-template-columns: var(--space-10) minmax(0, 1fr);
    gap: var(--space-3);
    align-items: center;
    margin-block-end: var(--space-2);
  }

  .un-panel__now img,
  .un-panel__blank {
    display: block;
    inline-size: var(--space-10);
    block-size: var(--space-10);
    border-radius: max(var(--radius-sm), var(--space-1-5));
    object-fit: cover;
    background: var(--color-surface-secondary);
  }

  .un-panel__words {
    display: grid;
    min-inline-size: 0;
    line-height: var(--leading-tight);
  }

  .un-panel__words b,
  .un-panel__words span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .un-panel__words b {
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
  }

  .un-panel__words span {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }
</style>
