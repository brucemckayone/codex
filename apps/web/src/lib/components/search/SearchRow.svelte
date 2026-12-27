<!--
  @component SearchRow

  One result on the search screen (Codex-4mxee.7.1; prototype H, kit/search.js
  `row`, round S2's list): one picture size, the title with the words you
  typed marked, and one quiet line under it, clipped rather than wrapped.
  What opens it leads that line (a lock and Members, a price, Bought), so the
  clip never hides it; open things say nothing, so the locked ones stand out.
  The best match is first by its size and its words: a larger picture, the
  heading face, its description, and Enter on a desktop.
-->
<script lang="ts">
  import { firstLetter } from '$lib/utils/format';
  import { LockIcon } from '$lib/components/ui/Icon';
  import { markParts, type RowTag, type SearchHit } from '$lib/search/screen';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';

  interface Props {
    hit: SearchHit;
    href: string;
    tokens: readonly string[];
    tag: RowTag | null;
    /** The quiet line's parts, each marked where the words found it. */
    meta: string[];
    best?: boolean;
    onopen: (hit: SearchHit) => void;
  }

  const { hit, href, tokens, tag, meta, best = false, onopen }: Props = $props();

  const title = $derived(markParts(hit.title, tokens));
  const description = $derived(best && hit.description ? markParts(hit.description, tokens) : []);
  const initial = $derived(firstLetter(hit.title) || '·');
</script>

<a
  class="sr-row"
  class:sr-row--best={best}
  {href}
  data-sr-nav
  data-sr-key={hit.key}
  data-sr-best={best ? '' : undefined}
  data-k={hit.kind}
  onclick={() => onopen(hit)}
>
  <span class="sr-pic" aria-hidden="true">
    {#if hit.thumbnail}
      <img src={getThumbnailUrl(hit.thumbnail, best ? 'md' : 'sm')} alt="" loading="lazy" />
    {:else}
      <i>{initial}</i>
    {/if}
  </span>
  <span class="sr-row__w">
    <b class="sr-row__t">{#each title as part, i (i)}{#if part.mark}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}</b>
    <span class="sr-row__m">
      {#if tag}
        <span class="sr-tag" data-locked={tag.locked ? '' : undefined}>
          {#if tag.locked}<LockIcon size={12} />{/if}{tag.text}
        </span>
      {/if}
      <span class="sr-row__mt">{meta.join(' · ')}</span>
    </span>
    {#if description.length > 0}
      <span class="sr-row__d">{#each description as part, i (i)}{#if part.mark}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}</span>
    {/if}
  </span>
  {#if best}<kbd class="sr-enter" aria-hidden="true">{m.search_enter()}</kbd>{/if}
</a>

<style>
  .sr-row {
    --sr-thumb-w: calc(var(--tap-target-min) * 1.5);
    --sr-thumb-h: calc(var(--tap-target-min) * 1.125);

    inline-size: calc(100% + 2 * var(--space-2));
    margin-inline: calc(-1 * var(--space-2));
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    column-gap: var(--space-3);
    min-block-size: var(--tap-target-min);
    padding: var(--space-2);
    border-radius: var(--radius-md);
    color: inherit;
    text-decoration: none;
  }

  @media (hover: hover) {
    .sr-row:hover {
      background: var(--sr-tint);
    }
  }

  .sr-row:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(-1 * var(--border-width-thick));
    background: var(--sr-tint);
  }

  /* A fixed box, so a tall cover never stretches its row: one size in a list. */
  .sr-pic {
    display: grid;
    place-items: center;
    inline-size: var(--sr-thumb-w);
    block-size: var(--sr-thumb-h);
    overflow: clip;
    border-radius: var(--radius-md);
    background: var(--sr-deep);
    color: var(--sr-on-media);
    font-family: var(--font-heading);
  }

  .sr-pic img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .sr-pic i {
    font-style: normal;
  }

  .sr-row__w {
    display: grid;
    gap: var(--space-1);
    min-inline-size: 0;
  }

  .sr-row__t,
  .sr-row__d {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
  }

  .sr-row__t {
    font-family: var(--font-heading);
    font-weight: var(--heading-weight, var(--font-semibold));
    color: var(--color-text);
    line-height: var(--leading-snug);
  }

  /* One line, clipped. What opens it leads, so the clip never hides it. */
  .sr-row__m {
    display: flex;
    align-items: center;
    gap: var(--space-1-5);
    min-inline-size: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    white-space: nowrap;
  }

  .sr-row__mt {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sr-tag {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    color: var(--color-text-secondary);
    font-weight: var(--font-medium);
  }

  .sr-tag :global(svg) {
    flex: none;
    inline-size: var(--space-3);
    block-size: var(--space-3);
  }

  .sr-tag[data-locked] {
    color: var(--color-text);
    font-weight: var(--font-semibold);
  }

  .sr-tag + .sr-row__mt::before {
    content: '·';
    margin-inline-end: var(--space-1-5);
  }

  .sr-row__d {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  /* The words that matched: a highlight in the accent, never bold. */
  mark {
    padding: 0;
    border-radius: var(--radius-xs);
    background: color-mix(in oklab, var(--color-brand-accent) 34%, transparent);
    color: inherit;
  }

  :global([data-theme='dark']) mark {
    background: color-mix(in oklab, var(--color-brand-accent) 22%, transparent);
    color: color-mix(in oklab, var(--color-brand-accent) 55%, var(--color-text));
  }

  /* The best match: a larger picture, the heading face, two lines on it. */
  .sr-row--best {
    --sr-thumb-w: calc(var(--tap-target-min) * 2.5);
    --sr-thumb-h: calc(var(--tap-target-min) * 1.875);

    grid-template-columns: auto minmax(0, 1fr);
  }

  .sr-row--best .sr-row__t {
    font-size: var(--text-lg);
    line-height: var(--leading-tight);
  }

  .sr-enter {
    display: none;
  }

  @media (max-width: 22.5rem) {
    .sr-row--best {
      --sr-thumb-w: calc(var(--tap-target-min) * 2);
      --sr-thumb-h: calc(var(--tap-target-min) * 1.5);
    }
  }

  @media (--breakpoint-lg) {
    .sr-row--best {
      --sr-thumb-w: calc(var(--tap-target-min) * 3.5);
      --sr-thumb-h: calc(var(--tap-target-min) * 2.625);

      grid-template-columns: auto minmax(0, 1fr) auto;
    }

    .sr-enter {
      display: inline-flex;
      align-self: center;
      padding: 0 var(--space-1-5);
      border-radius: var(--radius-sm);
      border: var(--border-width) var(--border-style) var(--color-border-strong);
      font: inherit;
      font-size: var(--text-xs);
      color: var(--color-text-secondary);
    }
  }
</style>
