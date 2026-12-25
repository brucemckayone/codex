<!--
  @component ForYouPickCard

  One of Picked's cards on For you (Org Home epic 5, Codex-4mxee.5.3;
  prototype H, kit/rows.js `pickCard` and kit/rows.css `.rw-pick`, decided
  2026-11-30). A portal and a piece are drawn by the SAME card, so the row is
  one size whatever the org picked (the owner, 2026-11-25: mixed sizes in a
  row "looks sooooo bad").

  The picture fills the card, one height for the row; its words sit over it
  on a scrim from the brand's own deep colour: a kicker (New, then what kind
  of thing it is and how long), its title, what it takes, and its verb.

  The card is a link to its page (one full-card link under the words, named
  by the title, a real address with JS off). Its verb is its own button
  (Codex-4mxee.10.6; H kit/feature.js `action`), once the person's access is
  read: "Watch now" or "Listen now" plays it here, small; "Buy for £6" goes
  to buy (the piece's checkout). Any other verb is the card's link.

  `layout="row"` (a single pick, which takes the row): its picture beside its
  words, at the card's own height.
-->
<script lang="ts">
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { page } from '$app/state';
  import { ArrowRightIcon, PlayIcon } from '$lib/components/ui/Icon';
  import LockIcon from '$lib/components/ui/Icon/LockIcon.svelte';
  import { toast } from '$lib/components/ui/Toast';
  import {
    player,
    type PlayablePiece,
  } from '$lib/components/player/global-player.svelte';
  import { offerPlayable, queueFrom } from '$lib/components/player/queue';
  import type { PickVerb, PickWords } from '$lib/for-you/takes';
  import { createCheckout } from '$lib/remote/checkout.remote';
  import {
    coverCropSizes,
    getThumbnailDimensions,
    getThumbnailSrcset,
  } from '$lib/utils/image';
  import { keepPage } from '$lib/utils/remote-form';
  import * as m from '$paraglide/messages';

  interface Props {
    href: string;
    title: string;
    image: string | null;
    /** "New · Video · 12:04": the parts already in words. */
    kicker: string;
    /**
     * Its line for this person ("Members", "Included with membership", "A
     * single purchase") and, still to buy, its button ("Buy for £12.00"): it
     * comes with the person's access, after the card; its line keeps its
     * place meanwhile, and the button says the verb.
     */
    words?: Promise<PickWords | null> | null;
    /** Its verb: Watch now, Listen now, Read now, Look inside. */
    cta: string;
    /** What its verb does once its words are in (`pickVerb`). */
    verbOf?: ((said: PickWords | null) => PickVerb) | null;
    /** What the small player needs to play it here, where it can. */
    play?: PlayablePiece | null;
    /** The piece a "Buy for" checks out (none for a portal). */
    buyId?: string | null;
    /** How wide the card is drawn, for the picture's `sizes`. */
    sizes: string;
    layout?: 'tile' | 'row';
  }

  const {
    href,
    title,
    image,
    kicker,
    words = null,
    cta,
    verbOf = null,
    play = null,
    buyId = null,
    sizes,
    layout = 'tile',
  }: Props = $props();

  const titleId = $props.id();
  const srcset = $derived(image ? getThumbnailSrcset(image) : '');
  const size = $derived(getThumbnailDimensions(image));

  // On the page, for Up next: the cards after it in its row.
  $effect(() => {
    if (play) return offerPlayable(play);
  });

  /** Pressed inside the tap, with no await before it (iOS's play rule). */
  function playHere(from: HTMLElement) {
    if (!play) return;
    const q = queueFrom(from, play.id);
    player.start(play, { queue: q.pieces, from: q.from });
  }

  /**
   * This card's own checkout, keyed by the card and not the piece: a form
   * object takes one `<form>`, and a move to For you draws the piece twice,
   * held over the page as it lands (`ForYouHeld`). Sharing one threw there.
   */
  const buy = $derived(buyId ? createCheckout.for(titleId) : null);
  const buyAttrs = $derived(
    buy ? keepPage(buy, () => toast.error(m.checkout_refusal_problem())) : {}
  );

  // A refused Buy says so in plain words, never the worker's message (the
  // paywall's rule, PreviewPlayer).
  $effect(() => {
    const result = buy?.result;
    if (!buy || !result || result.success !== false || buy.pending > 0) return;
    toast.error(
      result.code === 'ALREADY_PURCHASED'
        ? m.checkout_refusal_owned()
        : m.checkout_refusal_problem()
    );
  });
</script>

<article class="fy-pick" data-layout={layout}>
  <a class="fy-pick__hit" {href} aria-labelledby={titleId}></a>
  <span class="fy-pick__pic">
    {#if image}
      <img
        src={image}
        srcset={srcset || undefined}
        sizes={srcset ? coverCropSizes(sizes, 16 / 9, image) : undefined}
        width={size?.width}
        height={size?.height}
        alt=""
        loading="lazy"
        decoding="async"
      />
    {/if}
  </span>
  <span class="fy-pick__words">
    {#if kicker}
      <span class="fy-pick__kicker">{kicker}</span>
    {/if}
    <span class="fy-pick__title" id={titleId}>{title}</span>
    <span class="fy-pick__takes">
      <Awaits value={words} as="span">
        {#snippet children(said)}{#if said?.locked}<LockIcon size={12} />{/if}<span>{said?.line ?? ''}</span>{/snippet}
      </Awaits>
    </span>
    <Awaits value={words} as="span">
      {#snippet waiting()}
      <span class="fy-pick__cta">{cta}<ArrowRightIcon /></span>
      {/snippet}
      {#snippet children(said)}
      {@const verb = verbOf ? verbOf(said) : 'page'}
      {#if verb === 'play' && play}
        <button
          type="button"
          class="fy-pick__cta"
          data-pick-verb="play"
          data-play-id={play.id}
          aria-describedby={titleId}
          onclick={(event) => playHere(event.currentTarget)}
        >
          <PlayIcon />{cta}
        </button>
      {:else if verb === 'buy' && buy}
        <form class="fy-pick__buy" {...buyAttrs}>
          <input type="hidden" name="contentId" value={buyId} />
          <input type="hidden" name="cancelUrl" value={page.url.href} />
          <button
            type="submit"
            class="fy-pick__cta"
            data-pick-verb="buy"
            aria-describedby={titleId}
            disabled={buy.pending > 0}
          >
            {buy.pending > 0 ? m.common_loading() : (said?.cta ?? cta)}
          </button>
        </form>
      {:else}
        <span class="fy-pick__cta">{said?.cta ?? cta}<ArrowRightIcon /></span>
      {/if}
      {/snippet}
      {#snippet failed()}
      <span class="fy-pick__cta">{cta}<ArrowRightIcon /></span>
      {/snippet}
    </Awaits>
  </span>
</article>

<style>
  .fy-pick {
    /* The brand's own deep colours (prototype H, kit/kit.css --hp-*): the
       ground under a picture, its scrim, and the ink over it. */
    --_deep: oklch(from var(--color-brand-primary) 0.24 calc(c * 0.6) h);
    --_scrim: oklch(from var(--color-brand-primary) 0.17 calc(c * 0.45) h);
    --_ink: oklch(from var(--color-brand-primary) 0.97 0.012 h);

    position: relative;
    isolation: isolate;
    display: grid;
    align-content: end;
    block-size: 15rem;
    min-inline-size: 0;
    overflow: clip;
    border-radius: var(--radius-lg);
    background: var(--_deep);
    color: var(--_ink);
  }

  /* The card's link: the whole card, under its words (which let a press
     through to it, all but the verb). */
  .fy-pick__hit {
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }

  @media (--breakpoint-md) {
    .fy-pick {
      block-size: 16rem;
    }
  }

  @media (--breakpoint-xl) {
    .fy-pick {
      block-size: 18rem;
    }
  }

  /* The scrim: deep at the foot, gone by the top fifth. */
  .fy-pick::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background: linear-gradient(
      to top,
      color-mix(in oklab, var(--_scrim) 94%, transparent),
      color-mix(in oklab, var(--_scrim) 58%, transparent) 52%,
      transparent 84%
    );
  }

  .fy-pick:has(.fy-pick__hit:focus-visible) {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  .fy-pick__hit:focus-visible {
    outline: none;
  }

  .fy-pick__pic {
    position: absolute;
    inset: 0;
    z-index: -2;
    display: block;
  }

  .fy-pick__pic img {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  @media (prefers-reduced-motion: no-preference) {
    .fy-pick__pic img {
      transition: transform var(--duration-normal) var(--ease-default);
    }
  }

  @media (hover: hover) {
    .fy-pick:hover .fy-pick__pic img {
      transform: scale(var(--card-hover-scale, 1.02));
    }

    .fy-pick:hover .fy-pick__title {
      text-decoration: underline;
      text-underline-offset: var(--space-0-5);
    }
  }

  .fy-pick__words {
    position: relative;
    pointer-events: none;
    display: grid;
    justify-items: start;
    gap: var(--space-1);
    padding: var(--space-4);
    min-inline-size: 0;
  }

  /* A veil of the same scrim under the words alone, its top fading, so a
     bright photograph never reaches them (H's round B2). */
  .fy-pick__words::before {
    content: '';
    position: absolute;
    inset: calc(-1 * var(--space-5)) 0 0;
    z-index: -1;
    pointer-events: none;
    background: linear-gradient(
      to top,
      color-mix(in oklab, var(--_scrim) 72%, transparent) calc(100% - var(--space-5)),
      transparent
    );
  }

  .fy-pick__words > * {
    max-inline-size: 34rem;
  }

  .fy-pick__kicker {
    font-size: var(--text-sm);
    text-transform: var(--text-transform-label, none);
  }

  .fy-pick__title {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    /* Over a picture the title takes the scrim's ink, not the brand's
       heading colour (org-brand.css colours every `__title`). */
    color: inherit;
    font-family: var(--font-heading);
    font-size: var(--text-xl);
    font-weight: var(--heading-weight, var(--font-semibold));
    line-height: var(--leading-tight);
    text-wrap: balance;
    overflow-wrap: anywhere;
  }

  .fy-pick__takes {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    min-block-size: calc(var(--text-sm) * var(--leading-normal));
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    line-height: var(--leading-normal);
  }

  /* The verb: the card's one glint, as the cards' CTA (not a second link). */
  .fy-pick__cta {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
    margin-block-start: var(--space-1-5);
    padding: var(--space-1) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-interactive);
    color: var(--color-on-interactive);
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
  }

  .fy-pick__cta :global(svg) {
    flex: none;
    inline-size: 1em;
    block-size: 1em;
  }

  /* The verb as its own control (Codex-4mxee.10.6): above the card's link. */
  .fy-pick__buy {
    display: contents;
  }

  button.fy-pick__cta {
    pointer-events: auto;
    border: none;
    font-family: inherit;
    line-height: inherit;
    cursor: pointer;
  }

  button.fy-pick__cta:hover {
    background: var(--color-interactive-hover);
  }

  button.fy-pick__cta:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  button.fy-pick__cta:disabled {
    cursor: progress;
  }

  /* One pick takes the row: its picture beside its words, on the page's
     quiet surface. */
  @media (--breakpoint-md) {
    .fy-pick[data-layout='row'] {
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      align-content: stretch;
      background: var(--color-surface-secondary);
      color: var(--color-text);
    }

    .fy-pick[data-layout='row']::before,
    .fy-pick[data-layout='row'] .fy-pick__words::before {
      display: none;
    }

    .fy-pick[data-layout='row'] .fy-pick__pic {
      position: relative;
      z-index: auto;
    }

    .fy-pick[data-layout='row'] .fy-pick__pic img {
      position: absolute;
      inset: 0;
    }

    .fy-pick[data-layout='row'] .fy-pick__words {
      align-self: center;
      padding: var(--space-6);
    }

    .fy-pick[data-layout='row'] .fy-pick__kicker,
    .fy-pick[data-layout='row'] .fy-pick__takes {
      color: var(--color-text-secondary);
    }

    .fy-pick[data-layout='row'] .fy-pick__title {
      color: var(--color-heading);
      font-size: var(--text-2xl);
    }
  }
</style>
