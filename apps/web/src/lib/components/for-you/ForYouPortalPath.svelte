<!--
  @component ForYouPortalPath

  One portal this person is in, as prototype H's path card (kit/portal.js
  `pathCard`, kit/portal.css `.pt-card`; Codex-4mxee.5): who you are in,
  where you are, what is next.

  - The head: the portal's cover with its name, how far ("2 of 4 practices",
    and about how long is left when every practice still to do has a length)
    and a bar. It opens the portal.
  - Its stages in a row: numeral and name, gloss, a dot per practice (walked,
    next, still to come) and "N of M"; the stage that holds the next practice
    is ringed.
  - The next practice: its still, "Next · Stage II, Listening", its name, kind
    and length, the stage's gloss, and Start practice (Start reading for an
    article), straight into it inside the portal.

  With no path (past the first few, or its read failed) the head stands alone,
  so the card never claims stages it did not read. Two columns when the card
  is wide enough (a container query: it sits in For you's column, not the
  viewport). Not ported: H's round P6 "world" (a WebGL layer of the cover's
  colours behind the card); the card stands on the surface, as H's base.
-->
<script lang="ts">
  import type { ForYouPortal } from '$lib/for-you/types';
  import { formatDurationHuman } from '$lib/utils/format';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';

  interface Props {
    card: ForYouPortal;
    /** The portal's own page (its dashboard). */
    href: string;
  }

  const { card, href }: Props = $props();

  const path = $derived(card.path);
  const next = $derived(path?.next ?? null);
  const percent = $derived(Math.max(0, Math.min(100, Math.round(card.percent))));

  const howFar = $derived.by(() => {
    if (card.status === 'completed') return m.for_you_path_walked();
    if (card.status === 'not-started') return m.for_you_portal_not_started();
    const done = String(card.completedPractices);
    const total = String(card.totalPractices);
    const left = path?.minutesLeft;
    return left
      ? m.for_you_path_left({ done, total, time: formatDurationHuman(left * 60) })
      : m.for_you_portal_practices({ done, total });
  });

  const KIND = {
    video: m.content_type_video,
    audio: m.content_type_audio,
    written: m.content_type_article,
  } as const;

  const nextMeta = $derived(
    next
      ? [KIND[next.contentType](), formatDurationHuman(next.durationSeconds)]
          .filter(Boolean)
          .join(' · ')
      : ''
  );

  const nextHref = $derived(
    next
      ? `/journeys/${card.courseSlug || card.courseId}/practice/${next.slug ?? next.contentId}`
      : href
  );
</script>

<div class="pp-room">
  <article class="pp" data-pathed={path ? '' : undefined}>
    <a class="pp__head" {href}>
      {#if card.coverImageUrl}
        <img
          class="pp__cover"
          src={getThumbnailUrl(card.coverImageUrl, 'md')}
          alt=""
          loading="lazy"
        />
      {/if}
      <span class="pp__words">
        <span class="pp__title">{card.title}</span>
        <span class="pp__far">{howFar}</span>
        <span
          class="pp__bar"
          role="progressbar"
          aria-label={howFar}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span class="pp__fill" style:inline-size="{percent}%"></span>
        </span>
      </span>
    </a>

    {#if path}
      <div class="pp__body">
        {#if path.stages.length > 0}
          <ol class="pp__stages" aria-label={m.for_you_path_stages()}>
            {#each path.stages as stage (stage.id)}
              <li class="pp__stage" data-s={stage.state}>
                <span class="pp__num">{stage.numeral}</span>
                <span class="pp__name">{stage.name}</span>
                {#if stage.gloss}
                  <span class="pp__gloss">{stage.gloss}</span>
                {/if}
                <span class="pp__dots" aria-hidden="true">
                  {#each stage.dots as dot, index (index)}
                    <i data-s={dot}></i>
                  {/each}
                </span>
                <span class="pp__count">
                  {m.for_you_path_stage_count({
                    done: String(stage.done),
                    total: String(stage.total),
                  })}
                </span>
              </li>
            {/each}
          </ol>
        {/if}

        {#if next}
          <div class="pp__next">
            {#if next.thumbnailUrl}
              <img
                class="pp__still"
                src={getThumbnailUrl(next.thumbnailUrl, 'sm')}
                alt=""
                loading="lazy"
              />
            {:else}
              <span class="pp__still" aria-hidden="true"></span>
            {/if}
            <div class="pp__next-words">
              <p class="pp__over">
                {m.for_you_path_next({ numeral: next.stageNumeral, name: next.stageName })}
              </p>
              <p class="pp__next-title">{next.title}</p>
              {#if nextMeta}<p class="pp__meta">{nextMeta}</p>{/if}
              {#if next.stageGloss}<p class="pp__gloss">{next.stageGloss}</p>{/if}
            </div>
            <a class="pp__go" href={nextHref}>
              {next.contentType === 'written'
                ? m.for_you_path_start_reading()
                : m.for_you_path_start()}
            </a>
          </div>
        {:else}
          <div class="pp__next" data-done>
            <div class="pp__next-words">
              <p class="pp__over">{m.for_you_path_done_over()}</p>
              <p class="pp__next-title">{m.for_you_path_done_line()}</p>
            </div>
          </div>
        {/if}
      </div>
    {/if}
  </article>
</div>

<style>
  /* The card answers to its own room, not the viewport (For you's column). */
  .pp-room {
    container-type: inline-size;
  }

  .pp {
    display: grid;
    overflow: clip;
    border-radius: var(--radius-lg);
    border: var(--border-width) var(--border-style) var(--color-border);
    background: var(--color-surface);
  }

  /* Words on the cover: the media scrim, with neutral inks (as a topic's
     band), so no brand hue lies over the picture. */
  .pp__head {
    --_on: oklch(from var(--color-brand-primary) 0.97 0 h);
    --_on-quiet: oklch(from var(--color-brand-primary) 0.85 0 h);

    position: relative;
    isolation: isolate;
    display: grid;
    align-content: end;
    min-block-size: var(--space-48);
    padding: var(--space-5);
    background: var(--media-scrim);
    color: var(--_on);
    text-decoration: none;
  }

  .pp__cover {
    position: absolute;
    inset: 0;
    z-index: -2;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .pp__head::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(
      to top,
      color-mix(in oklab, var(--media-scrim) 92%, transparent),
      color-mix(in oklab, var(--media-scrim) 55%, transparent) 55%,
      transparent
    );
  }

  .pp__head:focus-visible,
  .pp__go:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .pp__words {
    display: grid;
    gap: var(--space-1);
  }

  /* Its own ink, not inherited: a heading-face rule outranked the link's and
     stood the brand's colour on the photograph (H's round P6b found the same). */
  .pp__title {
    color: var(--_on);
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    line-height: var(--leading-tight);
    text-wrap: balance;
  }

  .pp__far {
    font-size: var(--text-sm);
    color: var(--_on-quiet);
  }

  .pp__bar {
    display: block;
    block-size: var(--space-1);
    margin-block-start: var(--space-1);
    border-radius: var(--radius-full);
    background: color-mix(in oklab, currentColor 22%, transparent);
    overflow: clip;
  }

  .pp__fill {
    display: block;
    block-size: 100%;
    border-radius: inherit;
    background: var(--color-interactive);
  }

  .pp__body {
    display: grid;
    gap: var(--space-4);
    min-inline-size: 0;
    padding: var(--space-4);
  }

  .pp__stages {
    display: flex;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .pp__stage {
    flex: 1 0 calc(var(--space-32) + var(--space-4));
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-content: start;
    gap: var(--space-1) var(--space-2);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    border: var(--border-width) var(--border-style) var(--color-border);
    color: var(--color-text);
  }

  .pp__stage[data-s='now'] {
    border-color: var(--color-interactive);
    box-shadow: inset 0 0 0 var(--border-width) var(--color-interactive);
  }

  .pp__num {
    font-family: var(--font-heading);
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .pp__name {
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    line-height: var(--leading-snug);
  }

  .pp__stage[data-s='done'] .pp__name {
    color: var(--color-text-secondary);
  }

  .pp__stage .pp__gloss,
  .pp__dots,
  .pp__count {
    grid-column: 1 / -1;
  }

  .pp__gloss {
    margin: 0;
    font-size: var(--text-xs);
    font-style: italic;
    line-height: var(--leading-snug);
    color: var(--color-text-secondary);
    text-wrap: pretty;
  }

  .pp__dots {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    margin-block-start: auto;
    padding-block-start: var(--space-2);
  }

  .pp__dots i {
    inline-size: var(--space-2);
    block-size: var(--space-2);
    border-radius: var(--radius-full);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
  }

  .pp__dots i[data-s='done'] {
    border-color: var(--color-interactive);
    background: var(--color-interactive);
  }

  .pp__dots i[data-s='next'] {
    border-color: var(--color-interactive);
    box-shadow: 0 0 0 var(--space-0-5) var(--color-interactive-subtle);
  }

  .pp__count {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .pp__next {
    display: grid;
    grid-template-columns: var(--space-16) minmax(0, 1fr);
    align-items: center;
    gap: var(--space-3) var(--space-4);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-secondary);
  }

  .pp__next[data-done] {
    grid-template-columns: minmax(0, 1fr);
  }

  .pp__still {
    inline-size: var(--space-16);
    aspect-ratio: 1;
    border-radius: var(--radius-md);
    object-fit: cover;
    background: var(--color-border);
  }

  .pp__next-words {
    display: grid;
    gap: var(--space-0-5);
    min-inline-size: 0;
  }

  .pp__over,
  .pp__meta {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .pp__next-title {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-xl);
    line-height: var(--leading-tight);
    color: var(--color-heading);
  }

  .pp__go {
    grid-column: 1 / -1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-block-size: var(--space-10);
    padding-inline: var(--space-4);
    border-radius: var(--radius-button);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
    font-weight: var(--font-semibold);
    text-decoration: none;
    white-space: nowrap;
  }

  .pp__go:hover {
    background: var(--color-interactive-hover);
  }

  /* Wide enough: the head beside the body, and the next practice in a row
     with its Start at the end (H at 64rem and up). */
  @container (min-width: 44rem) {
    .pp[data-pathed] {
      grid-template-columns: minmax(calc(var(--space-48) + var(--space-16)), 0.75fr) minmax(0, 2fr);
    }

    .pp[data-pathed] .pp__head {
      min-block-size: 100%;
    }

    .pp__next {
      grid-template-columns: var(--space-20) minmax(0, 1fr) auto;
    }

    .pp__still {
      inline-size: var(--space-20);
    }

    .pp__go {
      grid-column: auto;
    }
  }
</style>
