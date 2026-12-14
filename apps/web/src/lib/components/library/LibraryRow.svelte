<!--
  @component LibraryRow

  One thing in Your library (Codex-4mxee.7.2; prototype H, kit/library.js
  `row`, lrow=rows): a small picture, the title, one quiet line of what it
  is to you, and a thin bar for how far you are. A row, not a card, because
  it stays easy to scan at a hundred things (as Spotify's and Apple Music's
  libraries are). Every row is this one size.

  The kind is an icon at the start of the line (the owner, 11-30: "some sort
  of icon just for quick glancing"), H's own for each (kit/app.js IC: film,
  listen, book, path); its word stays for a screen reader.

  A purchase or a portal paused by an open payment dispute (Codex-2hxff.60)
  is dimmed and its line says so; it still opens its page, which explains.
-->
<script lang="ts">
  import { BookIcon, HeadphonesIcon, RouteIcon, WatchIcon } from '$lib/components/ui/Icon';
  import { KIND_ONE, type LibEntry } from '$lib/library/parts';
  import { getThumbnailUrl } from '$lib/utils/image';

  interface Props {
    entry: LibEntry;
  }

  const { entry }: Props = $props();
</script>

<a
  class="lb-row"
  href={entry.href}
  data-library-row={entry.key}
  data-kind={entry.kind}
  data-paused={entry.paused ? '' : undefined}
  data-done={entry.done ? '' : undefined}
>
  <span class="lb-row__pic" aria-hidden="true">
    {#if entry.image}
      <img src={getThumbnailUrl(entry.image, 'sm')} alt="" loading="lazy" decoding="async" />
    {/if}
  </span>
  <span class="lb-row__words">
    <span class="lb-row__name">{entry.title}</span>
    <span class="lb-row__meta">
      <span class="lb-row__kind" aria-hidden="true">
        {#if entry.kind === 'video'}<WatchIcon />{:else if entry.kind === 'audio'}<HeadphonesIcon />{:else if entry.kind === 'written'}<BookIcon />{:else}<RouteIcon />{/if}
      </span>
      <span class="sr-only">{KIND_ONE[entry.kind]()}, </span>{entry.line}
    </span>
    {#if entry.pct !== null}
      <span class="lb-row__bar" style:--_p="{entry.pct}%" aria-hidden="true"></span>
    {/if}
  </span>
</a>

<style>
  .lb-row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: var(--space-3);
    min-block-size: var(--tap-target-min);
    padding: var(--space-2);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text);
    text-decoration: none;
    /* Off-screen rows are not drawn (a hundred things; web.dev). */
    content-visibility: auto;
    contain-intrinsic-size: auto calc(var(--tap-target-min) * 1.3 + 2 * var(--space-2));
    transition: background-color var(--duration-fast) var(--ease-out);
  }

  .lb-row:hover {
    background: var(--color-surface-secondary);
  }

  .lb-row:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* One picture size for every row; a portal's is its cover's 4:5. */
  .lb-row__pic {
    display: block;
    inline-size: calc(var(--tap-target-min) * 1.3);
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--color-surface-tertiary);
  }

  .lb-row[data-kind='portal'] .lb-row__pic {
    inline-size: calc(var(--tap-target-min) * 1.15);
    aspect-ratio: 4 / 5;
  }

  .lb-row__pic img {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .lb-row__words {
    display: grid;
    gap: var(--space-1);
    min-inline-size: 0;
  }

  /* `__name`, never `__title`: the brand's heading rule colours any class
     holding "-title" or "__title" in --color-heading, and a row's name is
     text, as H draws it. */
  .lb-row__name {
    display: -webkit-box;
    overflow: hidden;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    font-family: var(--font-heading);
    font-weight: var(--font-semibold);
    font-size: var(--text-base);
    line-height: var(--leading-snug);
    overflow-wrap: anywhere;
  }

  .lb-row__meta {
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
    line-height: var(--leading-snug);
  }

  /* Inline in the line, so a line that wraps keeps it at its start; it takes
     the line's own colour. */
  .lb-row__kind {
    display: inline-block;
    vertical-align: -0.16em;
    margin-inline-end: var(--space-1);
  }

  .lb-row__kind :global(svg) {
    display: block;
    inline-size: 1.05em;
    block-size: 1.05em;
  }

  .lb-row__bar {
    display: block;
    block-size: var(--space-1);
    margin-block-start: var(--space-1);
    overflow: hidden;
    border-radius: var(--radius-full);
    background: var(--color-border-subtle);
  }

  .lb-row__bar::after {
    content: '';
    display: block;
    inline-size: var(--_p, 0%);
    block-size: 100%;
    border-radius: inherit;
    background: var(--color-brand-primary);
  }

  .lb-row[data-done] .lb-row__meta {
    color: var(--color-text-tertiary);
  }

  .lb-row[data-paused] {
    opacity: var(--opacity-60);
  }

  @media (prefers-reduced-motion: reduce) {
    .lb-row {
      transition: none;
    }
  }
</style>
