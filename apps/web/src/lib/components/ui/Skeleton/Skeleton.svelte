<!--
  @component Skeleton

  A shape standing where content will be until it is read (Codex-4mxee.10.18,
  the owner's Breath and Condense): a picture's block is its frame, a pill is
  its button, and words wait on a band exactly as long as each line will be.
  It shows only once the wait outlasts `--delay-wait`, so a fast load never
  flashes it, and then breathes by its opacity alone, which the compositor
  runs. Reduce Motion: it holds still (`reset.css` collapses both).

  Where the content lands on a shape, `arrive.ts` turns the one into the
  other (Condense): the band drains off the words as they take their colour,
  a pill takes its own fill, a picture comes into focus.

  @prop {string | null} [width='100%'] - a block's width (CSS value); null: its class sizes it
  @prop {string | null} [height='1rem'] - a block's height (CSS value); null: its class sizes it
  @prop {number} [words] - words, not a block: about this many characters, a band per line
  @prop {number} [order] - its place in reading order: further down breathes a little later
  @prop {Snippet} [children] - what gives a block its size (a pill's icon and label), unseen

  @example
  <Skeleton width="200px" height="2rem" />
  <p class="meta"><Skeleton words={24} /></p>
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  interface Props extends HTMLAttributes<HTMLElement> {
    width?: string | null;
    height?: string | null;
    words?: number;
    order?: number;
    children?: Snippet;
  }

  const {
    class: className,
    width = '100%',
    height = '1rem',
    words,
    order,
    children,
    ...restProps
  }: Props = $props();

  // Words of the usual lengths, so the bands wrap where text would. Drawn
  // from an attribute by `::before`, so they are never the page's text (a
  // shape is server-rendered: no crawler or reader meets them).
  const TEXT =
    'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ';
  const placeholder = $derived(
    words ? TEXT.repeat(Math.ceil(words / TEXT.length)).slice(0, words).trim() : ''
  );
</script>

{#if words}
  <span
    class="skeleton skeleton--words {className ?? ''}"
    style:--i={order}
    data-words={placeholder}
    aria-hidden="true"
    {...restProps}
  ></span>
{:else}
  <div
    class="skeleton {className ?? ''}"
    style:width={width}
    style:height={height}
    style:--i={order}
    aria-hidden="true"
    {...restProps}
  >
    {@render children?.()}
  </div>
{/if}

<style>
  .skeleton {
    display: block;
    border-radius: var(--radius-sm, 4px);
    background-color: var(--color-surface-tertiary);
    contain: paint;
    /* In after the wait's threshold, then the breath: by opacity, never a
       colour (the compositor runs it), a little later further down. */
    animation:
      skeleton-in var(--duration-slow) var(--ease-out) var(--delay-wait) backwards,
      skeleton-breath calc(var(--duration-slowest) * 4) var(--ease-in-out)
        calc(var(--delay-wait) + var(--duration-slow) + var(--i, 0) * var(--duration-fast)) infinite;
  }

  .skeleton:global(.skeleton-circle) {
    border-radius: var(--radius-full, 9999px);
  }

  /* What sizes a block is not seen: the block is the shape. */
  .skeleton > :global(*) {
    visibility: hidden;
  }

  /* Words: clear letters under a bar as long as each line. A text
     decoration is drawn line by line, exactly as long as the line's words,
     and it is the same bar an arriving word starts under (below). */
  .skeleton--words {
    display: inline;
    background: none;
    user-select: none;
  }

  .skeleton--words::before {
    content: attr(data-words);
    color: transparent;
    text-decoration: line-through var(--color-surface-tertiary) min(1.1em, 0.86lh);
    text-decoration-skip-ink: none;
  }

  @keyframes skeleton-in {
    from {
      opacity: 0;
    }
  }

  @keyframes skeleton-breath {
    50% {
      opacity: var(--opacity-50);
    }
  }

  /* The arrival (`arrive.ts`): what lands where a shape stood starts as that
     shape, at the opacity its breath had reached (`--skeleton-at`), and
     becomes itself in one change. Plain properties, painted once a frame for
     0.6 s, on what is in view only. */
  :global([data-arrive]) {
    contain: paint;
  }

  /* The shape's colour, for the kinds that start from it (set on those
     alone: a custom property is inherited, so every inside is restyled). */
  :global([data-arrive='words']),
  :global([data-arrive='pill']) {
    --_skeleton-from: color-mix(
      in oklab,
      var(--color-surface-tertiary) calc(var(--skeleton-at, 1) * 100%),
      var(--color-background)
    );
  }

  /* Condense: the bar drains off the words as they show. A link or a bold
     inside starts clear under its own bar (WebKit draws a child's letters
     over its parent's bar, and at the parent's thickness). */
  :global([data-arrive='words']),
  :global([data-arrive='words'] *) {
    text-decoration: line-through var(--_skeleton-from) min(1.1em, 0.86lh);
    text-decoration-skip-ink: none;
    animation: skeleton-condense calc(var(--duration-slow) * 2) var(--ease-out) var(--skeleton-late, 0s) both;
  }

  :global([data-arrive='words'] *) {
    animation:
      skeleton-condense calc(var(--duration-slow) * 2) var(--ease-out) var(--skeleton-late, 0s) both,
      skeleton-ink calc(var(--duration-slow) * 2) var(--ease-out) var(--skeleton-late, 0s) both;
  }

  /* Words that land in a block (a card's, over its picture) come in bare:
     the block itself becomes the picture. By opacity, so their insides come
     with them unrestyled and the compositor runs it. */
  :global([data-arrive='ink']) {
    animation: skeleton-show calc(var(--duration-slow) * 2) var(--ease-out) var(--skeleton-late, 0s) both;
  }

  /* A pill takes its own fill and its label. */
  :global([data-arrive='pill']) {
    animation: skeleton-pill calc(var(--duration-slow) * 2) var(--ease-out) var(--skeleton-late, 0s) both;
  }

  /* A picture comes into focus where its frame stood: opacity and filter,
     which the compositor runs. Both end at the picture's own values (no
     closing keyframe), so a card's backdrop keeps its own blur and glow. */
  :global([data-arrive='picture']) {
    animation: skeleton-focus calc(var(--duration-slow) * 2) var(--ease-out) var(--skeleton-late, 0s) both;
  }

  @keyframes -global-skeleton-condense {
    70%,
    to {
      text-decoration-color: transparent;
    }
  }

  @keyframes -global-skeleton-ink {
    from {
      color: transparent;
    }
  }

  @keyframes -global-skeleton-show {
    from {
      opacity: 0;
    }
  }

  @keyframes -global-skeleton-pill {
    from {
      background-color: var(--_skeleton-from);
      color: transparent;
    }
  }

  @keyframes -global-skeleton-focus {
    from {
      opacity: 0;
      filter: blur(var(--space-4));
    }
  }
</style>
