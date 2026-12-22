<!--
  @component PiecePortals

  Every portal the piece is part of (Codex-4mxee.9.2; prototype H,
  kit/piece.js `portalsPart`), where the app's journey aside named only the
  first: each with its picture (none, and no box, without a cover), its
  place in it ("Practice 4 of 11, in stage II, Listening") and, in yours,
  how far you are; in any other, what it takes ("Open to you", its price).
  A free piece upsells the first ("If that lands"); anything else says
  where it sits.

  Streamed. Nothing shows while it loads (most pieces are in no portal); a
  failed read keeps its box and says so, never reads as "in none".
-->
<script lang="ts">
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { page } from '$app/state';
  import {
    type PiecePortal,
    placeLine,
    portalsHead,
  } from '$lib/piece/piece-page';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';

  interface Props {
    /** The rows, or null when the read failed. */
    portals: Promise<PiecePortal[] | null>;
    /** Free or for followers: the block upsells its portal. */
    free: boolean;
  }

  const { portals, free }: Props = $props();
  const uid = $props.id();
</script>

<Awaits value={portals}>
  {#snippet children(rows)}
  {#if rows === null}
    <section class="piece-portals" aria-labelledby="{uid}-h">
      <h2 class="sr-only" id="{uid}-h">{m.piece_portals_one_kicker()}</h2>
      <p class="piece-portals__failed" role="status">{m.piece_portals_failed()}</p>
    </section>
  {:else if rows.length > 0}
    {@const head = portalsHead(rows, free)}
    <section class="piece-portals" class:piece-portals--warm={free} aria-labelledby="{uid}-h">
      <p class="piece-portals__kicker">{head.kicker}</p>
      <h2 id="{uid}-h">{head.title}</h2>
      <p class="piece-portals__line">{head.line}</p>
      <ul class="piece-portals__list">
        {#each rows as row (row.id)}
          <li>
            <!-- No cover, no box: the words take the row (part 9 round 2). -->
            <a
              class="piece-portals__card"
              class:piece-portals__card--bare={!row.coverImageUrl}
              data-pc="portal"
              href={buildJourneyUrl(page.url, row)}
            >
              {#if row.coverImageUrl}
                <img src={getThumbnailUrl(row.coverImageUrl, 'sm')} alt="" draggable="false" />
              {/if}
              <span class="piece-portals__words">
                <b>{row.title}</b>
                {#if row.place}<span>{placeLine(row.place)}</span>{/if}
                {#if row.takes}
                  <span class="piece-portals__mine" data-pc="portal-takes">{row.takes}</span>
                {/if}
                {#if row.mine}
                  <span class="piece-portals__mine">
                    {m.piece_portal_you_are({ done: String(row.mine.done), total: String(row.mine.total) })}
                  </span>
                  <i
                    class="piece-portals__bar"
                    role="progressbar"
                    aria-label={m.piece_portal_progress_label({ title: row.title })}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={row.mine.percent}
                  ><b style:inline-size="{row.mine.percent}%"></b></i>
                {/if}
              </span>
            </a>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
  {/snippet}
</Awaits>

<style>
  .piece-portals {
    display: grid;
    gap: var(--space-2);
    padding: var(--space-5);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: max(var(--radius-xl), var(--space-4));
  }

  .piece-portals--warm {
    border-color: transparent;
    background: color-mix(in oklab, var(--color-interactive) 10%, var(--color-surface));
  }

  .piece-portals__kicker,
  .piece-portals__line,
  .piece-portals__failed {
    margin: 0;
    color: var(--color-text-secondary);
  }

  .piece-portals__kicker {
    font-size: var(--text-sm);
  }

  .piece-portals h2 {
    margin: 0;
    font-size: var(--text-xl);
  }

  .piece-portals__list {
    display: grid;
    gap: var(--space-2);
    margin: var(--space-2) 0 0;
    padding: 0;
    list-style: none;
  }

  .piece-portals__card {
    display: grid;
    grid-template-columns: var(--space-16) minmax(0, 1fr);
    gap: var(--space-3);
    align-items: center;
    padding: var(--space-2);
    border-radius: var(--radius-lg);
    background: color-mix(in oklab, var(--color-background) 70%, transparent);
    color: var(--color-text);
    text-decoration: none;
  }

  .piece-portals__card--bare {
    grid-template-columns: minmax(0, 1fr);
  }

  .piece-portals__card img {
    inline-size: var(--space-16);
    aspect-ratio: 1;
    border-radius: var(--radius-md);
    object-fit: cover;
    background: var(--color-surface-secondary);
  }

  .piece-portals__card:hover b {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .piece-portals__card:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .piece-portals__words {
    display: grid;
    gap: var(--space-0-5);
    min-inline-size: 0;
  }

  .piece-portals__words > span {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .piece-portals__words > .piece-portals__mine {
    color: var(--color-text);
  }

  .piece-portals__bar {
    display: block;
    block-size: var(--space-1);
    margin-block-start: var(--space-1);
    border-radius: var(--radius-full);
    background: color-mix(in oklab, var(--color-text) 10%, transparent);
    overflow: clip;
  }

  .piece-portals__bar b {
    display: block;
    block-size: 100%;
    background: var(--color-interactive);
  }
</style>
