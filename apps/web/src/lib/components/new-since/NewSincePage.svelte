<!--
  @component NewSincePage

  New since you were last here, its own page (Codex-4mxee.10.5; prototype H,
  kit/app.js `viewOne` and `bodyOne` for `view=new`, kit/newsince.js
  `nsAll`), for someone inside. The bar's "N new" and For you's "See all N"
  open it.

  - Its head: back to For you, then since when ("New since last Tuesday",
    "New this week" on a first visit) and what came in ("2 videos,
    1 recording. Newest first.").
  - Its body: everything that came in, ONE grid of wide cards, newest first
    (H `tp-grid`, data-cover="wide": four across, three below 1024, one on a
    phone). Nothing came in: "Nothing new since … You have seen it all."
  - A failed read keeps its box and says so: it never reads as nothing new.
-->
<script lang="ts">
  import PieceCard from '$lib/components/kinds/PieceCard.svelte';
  import {
    type NewSincePageData,
    newSinceEmpty,
    newSinceLine,
    newSinceTitle,
  } from '$lib/new-since/page';
  import { cappedSizes } from '$lib/utils/image';
  import * as m from '$paraglide/messages';

  interface Props {
    data: NewSincePageData;
    orgSlug: string;
  }

  const { data, orgSlug }: Props = $props();

  const titleId = $props.id();
  const now = $derived(new Date(data.now));
  const read = $derived(data.newSince);
  const title = $derived(read.ok ? newSinceTitle(read.value, now) : m.new_since_page_title());
  // One column on a phone, three to 1023, four from 1024: never past 24rem.
  const sizes = cappedSizes(92, '24rem');
</script>

<div class="ns-page">
  <header class="ns-page__head">
    <p class="ns-page__backline">
      <a class="ns-page__back" href="/">{m.new_since_back()}</a>
    </p>
    <div>
      <h1 class="ns-page__title" id={titleId}>{title}</h1>
      {#if read.ok}
        <p class="ns-page__line">{newSinceLine(read.value.pieces)}</p>
      {/if}
    </div>
  </header>

  {#if !read.ok}
    <p class="ns-page__quiet" role="status">{m.new_since_failed()}</p>
  {:else if read.value.pieces.length === 0}
    <p class="ns-page__empty">{newSinceEmpty(read.value, now)}</p>
  {:else}
    <section class="ns-page__all" aria-labelledby={titleId}>
      <ul class="ns-page__grid">
        {#each read.value.pieces as piece (piece.id)}
          <li>
            <PieceCard {piece} access={data.access} {orgSlug} {sizes} shape="16:9" />
          </li>
        {/each}
      </ul>
      {#if read.value.capped}
        <p class="ns-page__quiet">
          {m.new_since_capped({ count: String(read.value.pieces.length) })}
        </p>
      {/if}
    </section>
  {/if}
</div>

<style>
  /* The frame's page column, as For you's and Portals'. */
  .ns-page {
    width: 100%;
    max-width: var(--container-max);
    margin-inline: auto;
    padding: var(--space-8) var(--space-8) var(--space-16);
    display: flex;
    flex-direction: column;
    /* H `ap-v`: the head, then the body. */
    gap: var(--space-6);
  }

  @media (--below-md) {
    .ns-page {
      padding-inline: var(--space-4);
      padding-block-start: var(--space-6);
    }
  }

  /* H `ap-vhead`: back, then the name and its line. */
  .ns-page__head {
    display: grid;
    gap: var(--space-3);
  }

  /* H `tp-backline`: its own margin, beside the head's gap. */
  .ns-page__backline {
    margin: 0 0 var(--space-3);
  }

  /* H `tp-back`: a quiet link, a chevron before it. */
  .ns-page__back {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    padding-block: var(--space-1);
    color: var(--color-link);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    text-decoration: none;
  }

  .ns-page__back::before {
    content: '‹';
    font-size: var(--text-lg);
    line-height: 1;
  }

  .ns-page__back:hover {
    text-decoration: underline;
  }

  .ns-page__back:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }

  .ns-page__title {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    font-weight: var(--heading-weight, var(--font-semibold));
    line-height: var(--leading-tight);
    letter-spacing: var(--tracking-tight);
    overflow-wrap: anywhere;
  }

  .ns-page__line {
    margin: var(--space-1) 0 0;
    color: var(--color-text-secondary);
    text-wrap: pretty;
  }

  .ns-page__quiet {
    margin: 0;
    color: var(--color-text-secondary);
  }

  /* H `ap-empty`: one quiet, dashed box. */
  .ns-page__empty {
    margin: 0;
    padding: var(--space-10) var(--space-4);
    border: var(--border-width) dashed var(--color-border-strong);
    border-radius: var(--radius-lg);
    color: var(--color-text-secondary);
    text-align: center;
    text-wrap: balance;
  }

  .ns-page__all {
    display: grid;
    gap: var(--space-4);
    min-inline-size: 0;
  }

  /* H `tp-grid`, data-cover="wide": one card size in every line. */
  .ns-page__grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ns-page__grid > li {
    display: grid;
    min-inline-size: 0;
  }

  @media (--breakpoint-md) {
    .ns-page__grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (--breakpoint-lg) {
    .ns-page__grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
</style>
