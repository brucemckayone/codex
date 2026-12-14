<!--
  @component UpNextList

  Up next (Codex-4mxee.8.3; prototype H, kit/player.js `upNext`, kit/app.js
  `qmini`): what came after it where you pressed play, in order. A tap plays
  one now (what was before it goes). Drawn by the bar's panel and by the
  piece's page under its player.
-->
<script lang="ts">
  import { getThumbnailUrl } from '$lib/utils/image';
  import { player } from './global-player.svelte';

  interface Props {
    /** The heading's id, for the list's name. */
    headingId: string;
  }

  const { headingId }: Props = $props();
</script>

<section class="un-list" aria-labelledby={headingId} data-up-next>
  <header class="un-list__h">
    <h2 id={headingId}>Up next</h2>
    {#if player.queue.length > 0 && player.from}<span>From {player.from}</span>{/if}
  </header>
  {#if player.queue.length > 0}
    <ol class="un-list__rows">
      {#each player.queue as next (next.id)}
        {@const art = next.poster ? getThumbnailUrl(next.poster, 'sm') : null}
        <li>
          <button type="button" class="un-row" onclick={() => player.jump(next.id)}>
            {#if art}<img src={art} alt="" loading="lazy" />{:else}<span class="un-row__blank"></span>{/if}
            <span class="un-row__words"><b>{next.title}</b><span>{next.line}</span></span>
          </button>
        </li>
      {/each}
    </ol>
  {:else}
    <p class="un-list__none">Nothing after this one. It stops at the end.</p>
  {/if}
</section>

<style>
  .un-list {
    display: grid;
    gap: var(--space-2);
  }

  .un-list__h {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .un-list__h h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .un-list__h span,
  .un-list__none {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .un-list__none {
    margin: 0;
  }

  .un-list__rows {
    display: grid;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .un-row {
    display: grid;
    grid-template-columns: var(--space-11) minmax(0, 1fr);
    gap: var(--space-3);
    align-items: center;
    inline-size: 100%;
    padding: var(--space-1-5);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  @media (hover: hover) {
    .un-row:hover {
      background: var(--color-surface-secondary);
    }
  }

  .un-row:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  .un-row img,
  .un-row__blank {
    display: block;
    inline-size: var(--space-11);
    block-size: var(--space-11);
    border-radius: max(var(--radius-sm), var(--space-1-5));
    object-fit: cover;
    background: var(--color-surface-secondary);
  }

  .un-row__words {
    display: grid;
    gap: 2px;
    min-inline-size: 0;
    line-height: var(--leading-tight);
  }

  .un-row__words b,
  .un-row__words span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .un-row__words b {
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
  }

  .un-row__words span {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }
</style>
