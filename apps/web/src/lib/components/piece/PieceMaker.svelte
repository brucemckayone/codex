<!--
  @component PieceMaker

  Who made the piece, one row under the title (Codex-4mxee.9.2; prototype H,
  kit/piece.js `who`): their face, their name and a second line, to their
  page. Their line about themselves sits in About, opened, so nothing is
  said twice. Without a face, their initial.
-->
<script lang="ts">
  import { ChevronRightIcon } from '$lib/components/ui/Icon';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';

  interface Props {
    name: string;
    avatarUrl?: string | null;
    /** Their page; without one the row is not a link. */
    href?: string | null;
    /** The second line ("12 pieces"); none, and the name stands alone. */
    line?: string | null;
  }

  const { name, avatarUrl = null, href = null, line = null }: Props = $props();
</script>

{#snippet inner()}
  {#if avatarUrl}
    <img class="piece-maker__face" src={getThumbnailUrl(avatarUrl, 'sm')} alt="" draggable="false" />
  {:else}
    <span class="piece-maker__face piece-maker__mono" aria-hidden="true">{name.slice(0, 1)}</span>
  {/if}
  <span class="piece-maker__words">
    <b>{name}</b>
    {#if line}<span>{line}</span>{/if}
  </span>
  {#if href}<ChevronRightIcon class="piece-maker__go" />{/if}
{/snippet}

{#if href}
  <a class="piece-maker" data-pc="creator" {href} aria-label={m.piece_maker_see({ name })}>{@render inner()}</a>
{:else}
  <p class="piece-maker">{@render inner()}</p>
{/if}

<style>
  .piece-maker {
    display: grid;
    grid-template-columns: var(--space-11) minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-3);
    inline-size: 100%;
    margin: 0;
    padding: var(--space-1) 0;
    border-radius: var(--radius-lg);
    color: var(--color-text);
    text-decoration: none;
  }

  @container pc (min-width: 40rem) {
    .piece-maker {
      inline-size: auto;
      justify-self: start;
      grid-template-columns: var(--space-11) auto auto;
      padding-inline-end: var(--space-2);
    }
  }

  .piece-maker__face {
    inline-size: var(--space-11);
    aspect-ratio: 1;
    border-radius: var(--radius-full);
    object-fit: cover;
  }

  .piece-maker__mono {
    display: grid;
    place-items: center;
    background: var(--color-interactive-subtle);
    color: var(--color-link);
    font-family: var(--font-heading, inherit);
    font-size: var(--text-lg);
  }

  .piece-maker__words {
    display: grid;
    min-inline-size: 0;
  }

  .piece-maker__words b {
    font-weight: var(--font-semibold);
  }

  .piece-maker__words span {
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
  }

  .piece-maker :global(.piece-maker__go) {
    inline-size: var(--space-5);
    block-size: var(--space-5);
    color: var(--color-text-secondary);
  }

  a.piece-maker:hover b {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  a.piece-maker:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }
</style>
