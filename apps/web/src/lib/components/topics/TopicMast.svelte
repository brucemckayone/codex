<!--
  @component TopicMast

  A topic's top (Codex-4mxee.6.2; prototype H, kit/topic.js `ownHead`,
  rounds T1 and T2): its cover beside its name, a short line of its words,
  what is in it, and ONE next thing.

  THE WASH (T2, the owner: "full width wash with the deep panel"): the cover,
  blown up and blurred to its colours, under ONE uniform veil of the page's
  ground over the whole band, fading out below the top panel. Never patches
  behind words ("terrible"). The tiles on For you take their colour the
  same way (ForYouTopics): the app's covers come from the CDN without CORS,
  so no canvas can read their pixels. No cover: the brand's colour stands in.

  The words scan: a long blurb folds on a phone (More opens it in place).
-->
<script lang="ts">
  import type { TopicItem } from '$lib/components/topic/topic-card.types';
  import type { PieceType } from '$lib/kinds/filters';
  import type { NextThing } from '$lib/topics/page';
  import { LONG_BLURB } from '$lib/topics/page';
  import { formatDuration, formatPrice } from '$lib/utils/format';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { buildContentUrl } from '$lib/utils/subdomain';
  import { page } from '$app/state';
  import * as m from '$paraglide/messages';

  interface Props {
    topic: TopicItem;
    orgName: string;
    orgSlug: string;
    /** "9 pieces (5 videos, 4 articles) and 2 portals", or null with the list unread. */
    facts: string | null;
    next: NextThing | null;
    /** The element id a jump to the top scrolls to. */
    id: string;
  }

  const { topic, orgName, orgSlug, facts, next, id }: Props = $props();

  const cover = $derived(topic.coverImageUrl ?? null);
  const long = $derived((topic.description ?? '').length > LONG_BLURB);
  let open = $state(false);
  const blurbId = $props.id();
  const initial = $derived((Array.from(topic.name.trim())[0] ?? '').toUpperCase());
  const size = $derived(topic.name.length <= 16 ? 'short' : topic.name.length > 28 ? 'long' : undefined);

  const START: Record<PieceType, () => string> = {
    video: m.frame_kind_watch,
    audio: m.frame_kind_listen,
    written: m.frame_kind_read,
  };
  const KIND: Record<PieceType, () => string> = {
    video: m.content_type_video,
    audio: m.content_type_audio,
    written: m.content_type_article,
  };
  const hrefOf = (piece: { slug: string | null; id: string; organizationSlug: string | null }) =>
    buildContentUrl(page.url, {
      slug: piece.slug,
      id: piece.id,
      organizationSlug: piece.organizationSlug ?? orgSlug,
    });
</script>

<header class="tm" {id} data-covered={cover ? '' : undefined}>
  <div class="tm__ground" aria-hidden="true">
    {#if cover}
      <img class="tm__wash" src={getThumbnailUrl(cover, 'sm')} alt="" decoding="async" />
    {/if}
  </div>
  <!-- The topic's top: what a way in grows into (Codex-4mxee.6.3). -->
  <div class="tm__in" data-topic-top={topic.slug}>
    <div class="tm__words">
      <p class="tm__kicker">{m.topic_kicker({ org: orgName })}</p>
      <h1 class="tm__name" data-len={size} tabindex="-1">{topic.name}</h1>
      {#if topic.description}
        <p class="tm__desc" id={blurbId} data-long={long ? '' : undefined} data-open={open ? '' : undefined}>
          {topic.description}
        </p>
        {#if long}
          <button
            type="button"
            class="tm__fold"
            aria-expanded={open}
            aria-controls={blurbId}
            onclick={() => (open = !open)}
          >
            {open ? m.topic_less() : m.topic_more()}
          </button>
        {/if}
      {/if}
      {#if facts}<p class="tm__facts">{facts}</p>{/if}

      {#if next}
        <div class="tm__next" data-how={next.how}>
          {#if next.how === 'member'}
            <p class="tm__label">
              {next.all ? m.kind_who_member() : m.topic_some_for_members({ count: String(next.count) })}
            </p>
            <p class="tm__line">{next.all ? m.topic_members_all() : m.topic_members_rest()}</p>
            <a class="tm__go" href="/pricing">{m.topic_see_membership()}</a>
          {:else}
            {@const piece = next.piece}
            <p class="tm__label">{next.how === 'buy' ? m.kind_who_buy() : m.topic_start_here()}</p>
            <div class="tm__row">
              <a class="tm__piece" href={hrefOf(piece)}>
                {#if piece.thumbnail}
                  <img src={getThumbnailUrl(piece.thumbnail, 'sm')} alt="" loading="lazy" decoding="async" />
                {:else}
                  <span class="tm__blank" aria-hidden="true"></span>
                {/if}
                <span class="tm__piece-words">
                  <b>{piece.title}</b>
                  <span>
                    {KIND[piece.contentType]()}{#if piece.durationSeconds}, {formatDuration(piece.durationSeconds)}{/if}
                  </span>
                </span>
              </a>
              <a class="tm__go" href={hrefOf(piece)}>
                {next.how === 'buy'
                  ? m.topic_buy_for({ price: formatPrice(piece.priceCents ?? 0) })
                  : START[piece.contentType]()}
              </a>
            </div>
          {/if}
        </div>
      {/if}
    </div>
    <figure class="tm__pic" data-topic-pic>
      {#if cover}
        <img
          src={getThumbnailUrl(cover, 'lg')}
          srcset="{getThumbnailUrl(cover, 'md')} 640w, {getThumbnailUrl(cover, 'lg')} 1280w"
          sizes="(min-width: 64rem) 32rem, 100vw"
          alt=""
          decoding="async"
        />
      {:else}
        <span class="tm__mark" aria-hidden="true">{initial}</span>
      {/if}
    </figure>
  </div>
</header>

<style>
  /* The band: as wide as the page's whole room. Its ground (the wash under
     one veil) runs past its foot and fades out there, under the page that
     follows; the words above it are never faded. */
  .tm {
    position: relative;
    isolation: isolate;
    padding: var(--space-10) var(--space-8) var(--space-8);
  }

  .tm__ground {
    --_fade: linear-gradient(to bottom, black 60%, transparent);

    position: absolute;
    inset: 0 0 calc(-1 * var(--space-24));
    z-index: -1;
    overflow: clip;
    background: color-mix(
      in oklab,
      var(--color-brand-primary) calc(var(--opacity-20) * 100%),
      var(--color-background)
    );
    -webkit-mask-image: var(--_fade);
    mask-image: var(--_fade);
    pointer-events: none;
  }

  .tm[data-covered] .tm__ground {
    background: none;
  }

  /* The cover, blown up and blurred to its colours … */
  .tm__wash {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
    filter: blur(var(--blur-xl)) saturate(1.4);
    transform: scale(1.6);
  }

  /* … under ONE uniform veil of the page's ground, over the whole band. */
  .tm[data-covered] .tm__ground::after {
    content: '';
    position: absolute;
    inset: 0;
    background: color-mix(
      in oklab,
      var(--color-background) calc(var(--opacity-70) * 100%),
      transparent
    );
  }

  .tm__in {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-6);
    max-inline-size: var(--container-max);
    margin-inline: auto;
  }

  @media (--breakpoint-lg) {
    .tm__in {
      grid-template-columns: minmax(0, 1fr) minmax(0, 32rem);
      align-items: center;
      gap: var(--space-10);
    }
  }

  .tm__words {
    display: grid;
    gap: var(--space-3);
    min-inline-size: 0;
    align-content: start;
  }

  .tm__kicker {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    color: var(--color-text-secondary);
  }

  .tm__name {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-size: var(--text-4xl);
    line-height: var(--leading-tight);
    overflow-wrap: anywhere;
    text-wrap: balance;
  }

  .tm__name:focus {
    outline: none;
  }

  .tm__name[data-len='short'] {
    font-size: var(--text-5xl);
  }

  .tm__name[data-len='long'] {
    font-size: var(--text-3xl);
  }

  /* Short words over a picture, never a block of text. */
  .tm__desc {
    margin: 0;
    max-inline-size: 44ch;
    font-size: var(--text-lg);
    text-wrap: pretty;
  }

  @media (--below-md) {
    .tm {
      padding-inline: var(--space-4);
    }

    .tm__desc[data-long]:not([data-open]) {
      display: -webkit-box;
      overflow: hidden;
      -webkit-line-clamp: 4;
      line-clamp: 4;
      -webkit-box-orient: vertical;
    }
  }

  @media (--breakpoint-md) {
    .tm__fold {
      display: none;
    }
  }

  .tm__fold {
    justify-self: start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-link);
    font: inherit;
    font-weight: var(--font-semibold);
    cursor: pointer;
  }

  .tm__facts {
    margin: 0;
    color: var(--color-text-secondary);
  }

  .tm__next {
    display: grid;
    gap: var(--space-2);
    margin-block-start: var(--space-2);
  }

  .tm__label {
    margin: 0;
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    text-transform: uppercase;
    letter-spacing: var(--tracking-wide);
    color: var(--color-text-secondary);
  }

  .tm__line {
    margin: 0;
  }

  .tm__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .tm__piece {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-inline-size: 0;
    color: inherit;
    text-decoration: none;
  }

  .tm__piece img,
  .tm__blank {
    flex: none;
    inline-size: var(--space-20);
    aspect-ratio: 16 / 9;
    border-radius: var(--radius-md);
    object-fit: cover;
    background: var(--color-surface-secondary);
  }

  .tm__piece-words {
    display: grid;
    min-inline-size: 0;
  }

  .tm__piece-words span {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .tm__go {
    display: inline-flex;
    align-items: center;
    min-block-size: var(--space-11);
    padding-inline: var(--space-5);
    border-radius: var(--radius-full);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
    font-weight: var(--font-semibold);
    text-decoration: none;
    justify-self: start;
  }

  .tm__go:focus-visible,
  .tm__piece:focus-visible,
  .tm__fold:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .tm__pic {
    margin: 0;
    overflow: clip;
    aspect-ratio: 16 / 10;
    border-radius: var(--radius-xl);
    background: color-mix(
      in oklab,
      var(--color-brand-primary) calc(var(--opacity-30) * 100%),
      var(--color-surface)
    );
  }

  .tm__pic img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .tm__mark {
    display: grid;
    place-items: center;
    block-size: 100%;
    font-family: var(--font-heading);
    font-size: var(--text-5xl);
    color: var(--color-text-secondary);
  }
</style>
