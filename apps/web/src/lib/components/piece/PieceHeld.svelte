<!--
  @component PieceHeld

  A piece's page, held, while it is read (Codex-4mxee.10.18 step 2;
  prototype H, round M1 section 2): on a desktop the page grows out of the
  card you pressed, on the travel spring, its words following once the box
  is most of the way, and what is in it is what the card already holds: its
  picture as the page's picture, its title as the page's title. The rest of
  the page fills in when it is read.

  It is a picture of the page's first frame, laid out as the page lays
  itself out (ContentDetailView's piece look, `pc-*`: the same container,
  the same grid, the same hero and title), so when the page is drawn under
  it nothing moves. `piece-held.test.ts` holds the two layouts equal. It
  takes no input: the page's own controls come with the page.
-->
<script lang="ts">
  import type { PieceHeld } from '$lib/piece/piece-hold.svelte';
  import PieceTop from './PieceTop.svelte';

  interface Props {
    held: PieceHeld;
    /** Where the page's Back will go, in words ("Back to Watch"). */
    back: string;
  }

  const { held, back }: Props = $props();

  // The card's box inside the place's, the clip the grow starts from.
  const inset = $derived({
    top: Math.max(0, held.from.top),
    right: Math.max(0, held.place.left + held.place.width - (held.from.left + held.from.width)),
    bottom: Math.max(0, window.innerHeight - (held.from.top + held.from.height)),
    left: Math.max(0, held.from.left - held.place.left),
  });
</script>

<div
  class="piece-held"
  inert
  aria-hidden="true"
  style:inset-inline-start="{held.place.left}px"
  style:inline-size="{held.place.width}px"
  style:--_t="{inset.top}px"
  style:--_r="{inset.right}px"
  style:--_b="{inset.bottom}px"
  style:--_l="{inset.left}px"
>
  <PieceTop label={back} onback={() => {}} />
  <div class="piece-held__page">
    <div class="piece-held__grid" data-kind={held.kind}>
      <div class="piece-held__col">
        <div class="piece-held__hero">
          {#if held.image}<img src={held.image} alt="" />{/if}
        </div>
        <div class="piece-held__words">
          <p class="piece-held__crumb">&nbsp;</p>
          <p class="piece-held__title">{held.title}</p>
          <span class="piece-held__line skeleton"></span>
        </div>
      </div>
      <div class="piece-held__aside"></div>
    </div>
  </div>
</div>

<style>
  /* Over the place's column, from the top of the window to its foot. The
     frame's sidebar beside it, and anything over the page, stay as they are. */
  .piece-held {
    position: fixed;
    inset-block: 0;
    z-index: var(--z-fixed);
    overflow: clip;
    background: var(--color-background);
    clip-path: inset(0 round 0);
    transition: clip-path var(--duration-travel) var(--ease-travel);
  }

  /* The grow: from the card's box to the column, on the travel spring. */
  @starting-style {
    .piece-held {
      clip-path: inset(var(--_t) var(--_r) var(--_b) var(--_l) round var(--radius-lg));
    }
  }

  /* ContentDetailView's piece look (`.content-detail[data-look='piece']`,
     `.pc-grid`, `.pc-col`, `.pc-words`): the same container and the same
     boxes, so the page lands where this was drawn. */
  .piece-held__page {
    container: pc / inline-size;
  }

  .piece-held__grid {
    display: grid;
    gap: var(--space-8);
    max-inline-size: 60rem;
    margin-inline: auto;
    padding: var(--space-4) var(--space-4) 0;
  }

  .piece-held__col,
  .piece-held__words {
    display: grid;
    align-content: start;
    min-inline-size: 0;
  }

  .piece-held__col {
    gap: var(--space-5);
  }

  .piece-held__words {
    gap: var(--space-4);
    animation: piece-held-words var(--duration-travel) var(--ease-travel) backwards;
  }

  /* A film's stage (`.content-detail__player`), or an article's picture (`.pc-picture`). */
  .piece-held__hero {
    overflow: hidden;
    aspect-ratio: 16 / 9;
    border-radius: var(--radius-lg);
    background: var(--color-surface-tertiary);
  }

  .piece-held__grid[data-kind='written'] .piece-held__hero {
    overflow: clip;
    aspect-ratio: 21 / 9;
    background: var(--color-surface-secondary);
  }

  .piece-held__hero img {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  /* The crumb's line (`.pc-crumb`, a breadcrumb's type), kept as the page keeps it while its course is read. */
  .piece-held__crumb {
    margin: 0;
    font-size: var(--text-sm);
  }

  .piece-held__title {
    margin: 0;
    font-family: var(--font-heading, inherit);
    font-size: var(--text-3xl);
    font-weight: var(--font-bold);
    line-height: var(--leading-tight);
    color: var(--color-heading, var(--color-text));
  }

  .piece-held__line {
    inline-size: 40%;
    block-size: var(--space-4);
    border-radius: var(--radius-md);
  }

  @container pc (min-width: 40rem) {
    .piece-held__title {
      font-size: var(--text-4xl);
    }
  }

  @container pc (min-width: 48rem) {
    .piece-held__grid {
      padding-inline: var(--space-6);
    }
  }

  @container pc (min-width: 64rem) {
    .piece-held__grid {
      max-inline-size: 84rem;
      grid-template-columns: minmax(0, 1fr) 22rem;
      column-gap: var(--space-10);
    }

    .piece-held__grid[data-kind='written'] .piece-held__words {
      max-inline-size: 42rem;
    }
  }

  /* H's choreography: the thing you touched leads, the words follow once
     the box is most of the way. */
  @keyframes piece-held-words {
    0%,
    35% {
      opacity: 0;
    }
    90%,
    100% {
      opacity: 1;
    }
  }
</style>
