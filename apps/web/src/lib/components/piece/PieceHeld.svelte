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

  What the card does not hold waits as shapes in the real blocks' places
  (step 3b): the crumb, the kind line, who made it, the actions, About, an
  article's body, and More beside it; a recording's player waits as its
  stage's frame (the stage a person who can play it lands on; a locked
  recording's card is shorter). They show only if the read outlasts the
  wait's threshold, and the page's blocks become themselves where they land
  on them (`arrive.ts`, handed over from here).
-->
<script lang="ts">
  import { arrive, measure, settle } from '$lib/components/ui/Skeleton/arrive';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import type { PieceHeld } from '$lib/piece/piece-hold.svelte';
  import PieceTop from './PieceTop.svelte';

  interface Props {
    held: PieceHeld;
  }

  const { held }: Props = $props();

  let root = $state<HTMLElement>();

  // The page lands under the held page before it lets go: its blocks become
  // themselves from where these shapes stood, in the frame it is drawn. A
  // piece page already there (a card pressed on one) is not the one landing.
  // The shapes are measured in the frame after they are drawn, and stopped
  // in the frame that draws the page, once the router's work is done: read
  // then, they are styled with what that frame styles anyway (read in the
  // router's task, they styled the page a second time).
  $effect(() => {
    const place = document.getElementById('main-content');
    if (!place) return;
    const ahead = requestAnimationFrame(() => measure(root));
    const before = place.querySelector('.content-detail');
    const watch = new MutationObserver(() => {
      const page = [...place.querySelectorAll('.content-detail')].find((p) => p !== before);
      if (!page) return;
      watch.disconnect();
      requestAnimationFrame(() => arrive(page, settle(root)));
    });
    watch.observe(place, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(ahead);
      watch.disconnect();
    };
  });

  // The card's box inside the place's, the clip the grow starts from.
  const inset = $derived({
    top: Math.max(0, held.from.top),
    right: Math.max(0, held.place.left + held.place.width - (held.from.left + held.from.width)),
    bottom: Math.max(0, window.innerHeight - (held.from.top + held.from.height)),
    left: Math.max(0, held.from.left - held.place.left),
  });
</script>

<div
  bind:this={root}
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
  <PieceTop label={held.back} onback={() => {}} />
  <div class="piece-held__page">
    <div class="piece-held__grid" data-kind={held.kind}>
      <div class="piece-held__col">
        <div class="piece-held__hero">
          <!-- A recording's player is its stage, the hero's frame, waiting. -->
          {#if held.kind === 'audio'}<Skeleton height="100%" />{:else if held.image}<img src={held.image} alt="" />{/if}
        </div>
        <div class="piece-held__words">
          <p class="piece-held__crumb"><Skeleton words={14} /></p>
          <p class="piece-held__title">{held.title}</p>
          <p class="piece-held__meta"><Skeleton words={26} order={1} /></p>
          <div class="piece-held__maker">
            <Skeleton class="skeleton-circle" width="var(--space-11)" height="var(--space-11)" order={2} />
            <span class="piece-held__maker-words">
              <b><Skeleton words={14} order={2} /></b>
              <span><Skeleton words={16} order={3} /></span>
            </span>
          </div>
          <div class="piece-held__actions">
            {#each [4, 5, 6] as order (order)}
              <Skeleton class="piece-held__pill" width="auto" height="auto" {order}><i></i><span>&nbsp;</span></Skeleton>
            {/each}
          </div>
          <div class="piece-held__about">
            <p><Skeleton words={150} order={7} /></p>
          </div>
          {#if held.kind === 'written'}
            <!-- An article's body: its first heading and lines. -->
            <div class="piece-held__body">
              <p class="piece-held__body-h"><Skeleton words={22} order={8} /></p>
              <p class="piece-held__body-p"><Skeleton words={330} order={9} /></p>
            </div>
          {/if}
        </div>
      </div>
      <div class="piece-held__aside">
        <section class="piece-held__more">
          <h2><Skeleton words={24} /></h2>
          <div class="piece-held__row">
            {#each [1, 2, 3, 4] as order (order)}
              <Skeleton class="piece-held__card" height="auto" {order} />
            {/each}
          </div>
        </section>
      </div>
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

  /* The kind line (`.pc-meta`). */
  .piece-held__meta {
    margin: calc(-1 * var(--space-2)) 0 0;
    font-size: var(--text-sm);
  }

  /* Who made it (PieceMaker: `.piece-maker`, its face and its two lines). */
  .piece-held__maker {
    display: grid;
    grid-template-columns: var(--space-11) minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-3);
    inline-size: 100%;
    margin: 0;
    padding: var(--space-1) 0;
  }

  .piece-held__maker-words {
    display: grid;
    min-inline-size: 0;
  }

  .piece-held__maker-words span {
    font-size: var(--text-sm);
  }

  /* The actions (PieceActions: `.piece-actions`, each pill a button). */
  .piece-held__actions {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: var(--space-2);
  }

  .piece-held__actions :global(.piece-held__pill) {
    display: grid;
    justify-items: center;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-1);
    border-radius: max(var(--radius-lg), var(--space-3));
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
  }

  .piece-held__actions :global(.piece-held__pill > i) {
    inline-size: var(--space-6);
    block-size: var(--space-6);
  }

  /* About (PieceAbout: `.piece-about`, closed at three lines). */
  .piece-held__about {
    display: grid;
    padding: var(--space-3) var(--space-4);
    border-radius: max(var(--radius-lg), var(--space-3));
    background: var(--color-surface-secondary);
  }

  .piece-held__about p {
    margin: 0;
    line-height: var(--leading-relaxed);
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
  }

  /* An article's body (`.content-detail__body`, its prose's first heading and paragraph). */
  .piece-held__body {
    margin-top: var(--space-4);
    padding-top: var(--space-4);
    border-top: var(--border-width) var(--border-style) var(--color-border);
  }

  .piece-held__body-h {
    margin: 0;
    font-family: var(--font-heading, var(--font-sans));
    font-size: var(--text-3xl);
    line-height: var(--leading-snug);
  }

  .piece-held__body-p {
    margin: var(--space-4) 0;
    font-size: var(--text-base);
    line-height: var(--leading-relaxed);
  }

  /* More from who made it, beside the piece (the page's `.piece-more`). */
  .piece-held__aside {
    display: grid;
    align-content: start;
    min-inline-size: 0;
  }

  .piece-held__more h2 {
    margin: 0 0 var(--space-3);
    font-size: var(--text-lg);
  }

  .piece-held__row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);
  }

  /* A card at the shelf's shape: its 1:1 picture and the words under it, at its radius. */
  .piece-held__row :global(.piece-held__card) {
    aspect-ratio: 2 / 3;
    border-radius: min(var(--radius-md), var(--space-4));
  }

  @container pc (min-width: 40rem) {
    .piece-held__title {
      font-size: var(--text-4xl);
    }

    .piece-held__maker {
      inline-size: auto;
      justify-self: start;
      grid-template-columns: var(--space-11) auto auto;
      padding-inline-end: var(--space-2);
    }

    .piece-held__actions {
      grid-auto-columns: minmax(7rem, max-content);
      justify-content: start;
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
