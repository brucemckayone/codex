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
    is ringed. Each is a button (H kit/portal.js `pathCard`, app.js's
    `data-pt-stage`; Codex-4mxee.10.6): pressed, its practices open under the
    card, each with its verb (`PortalStageRows`); pressed again, or another
    stage pressed, it closes.
  - The next practice: its still, "Next · Stage II, Listening", its name, kind
    and length, the stage's gloss, and Start practice (Start reading for an
    article), straight into it inside the portal.

  With no path (past the first few, its read failed, or it no longer opens for
  them) the head stands alone, so the card never claims stages it did not
  read; it still says how big the portal is, and why its stages are missing
  (`noPath`). Two columns when the card
  is wide enough (a container query: it sits in For you's column, not the
  viewport).

  It stands on its portal's world (Codex-4mxee.10.3; H round P6, the decided
  `pfade=dark`): `PathWorld` behind the whole panel, dark in both themes as
  the portal's own page is. The panel is its own dark scope
  (`data-theme="dark"`), and its parts carry `data-org-brand`, so the brand
  is worked out again for the dark ground (org-brand.css) from the layout's
  inherited brand inputs. Before its first frame, and with no WebGL2, a CSS
  ground of the same colours shows. The cover falls away into the world (its
  own alpha, `--pf-mask`), and nothing lies between the words and the world.
-->
<script lang="ts">
  import { hasPlayerHost } from '$lib/components/player/global-player.svelte';
  import { PathWorld, resolveWorld } from '$lib/components/ui/PortalWorld';
  import type { PortalPathPractice } from '$lib/for-you/portal-path';
  import { startPracticeHref, startPracticeInTap } from '$lib/portals/inside/start';
  import type { ForYouPortal } from '$lib/for-you/types';
  import { formatDurationHuman, kindWord } from '$lib/utils/format';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';
  import PortalStageRows from './PortalStageRows.svelte';

  interface Props {
    card: ForYouPortal;
    /** The portal's own page (its dashboard). */
    href: string;
  }

  const { card, href }: Props = $props();
  // The layout's one player, read while the card is made (a context: asked
  // for in the tap it throws).
  const hosted = hasPlayerHost();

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

  /** With no stages to show: how big it is (the list says), and why not. */
  const size = $derived(
    path || card.practiceCount === 0
      ? null
      : [
          card.stageCount === 1
            ? m.card_meta_stages_one({ count: card.stageCount })
            : m.card_meta_stages({ count: card.stageCount }),
          card.practiceCount === 1
            ? m.card_meta_practices_one({ count: card.practiceCount })
            : m.card_meta_practices({ count: card.practiceCount }),
        ].join(' · ')
  );
  const why = $derived(
    card.noPath === 'failed'
      ? m.for_you_path_failed()
      : card.noPath === 'closed'
        ? m.for_you_path_closed()
        : null
  );

  const nextMeta = $derived(
    next
      ? [kindWord(next.contentType), formatDurationHuman(next.durationSeconds)]
          .filter(Boolean)
          .join(' · ')
      : ''
  );

  /** A practice opens inside its portal (Codex-4mxee.11.3). */
  const practiceHref = (practice: Pick<PortalPathPractice, 'slug' | 'contentId'>) =>
    startPracticeHref(card, practice);

  const nextHref = $derived(next ? practiceHref(next) : href);

  /** The stage pressed open, if any: one at a time, as H. */
  let openId = $state<string | null>(null);
  const openStage = $derived(
    openId ? (path?.stages.find((stage) => stage.id === openId) ?? null) : null
  );
  const openBoxId = $derived(`pp-open-${card.courseId}`);

  function toggle(stageId: string) {
    openId = openId === stageId ? null : stageId;
  }

  const world = $derived(resolveWorld(card.world));
  const coverUrl = $derived(card.coverImageUrl ? getThumbnailUrl(card.coverImageUrl, 'md') : null);
  /** One world per portal, world and cover: a new one starts afresh. */
  const worldKey = $derived(`${card.courseId}|${world}|${coverUrl ?? ''}`);
  /** What its world drew, kept for its key only (PathWorld `onworld`). */
  let reported = $state<{ key?: string; drawn?: boolean; tone?: string; bg?: string; g1?: string; g2?: string }>({});
  const drawnWorld = $derived(reported.key === worldKey ? reported : {});
  function onworld(patch: { drawn?: boolean; tone?: string; bg?: string; g1?: string; g2?: string }) {
    reported = { ...drawnWorld, ...patch, key: worldKey };
  }
</script>

<div class="pp-room">
  <article
    class="pp"
    data-pathed={path ? '' : undefined}
    data-fade="dark"
    data-theme="dark"
    data-world={world}
    data-lettered={card.lettered ? '' : undefined}
    data-fade-drawn={drawnWorld.drawn ? '' : undefined}
    style:--pf-world={drawnWorld.tone}
    style:--pf-bg={drawnWorld.bg}
    style:--pf-g1={drawnWorld.g1}
    style:--pf-g2={drawnWorld.g2}
  >
    {#key worldKey}
      <PathWorld
        {world}
        cover={coverUrl}
        stages={path?.stages ?? []}
        finished={card.status === 'completed'}
        name={`Your portal: ${card.title}`}
        {onworld}
      />
    {/key}
    <a class="pp__head" {href} data-org-brand>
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
        {#if size}<span class="pp__far">{size}</span>{/if}
        {#if why}<span class="pp__far">{why}</span>{/if}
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
      <div class="pp__body" data-org-brand>
        {#if path.stages.length > 0}
          <ol class="pp__stages" aria-label={m.for_you_path_stages()}>
            {#each path.stages as stage (stage.id)}
              <li>
                <button
                  type="button"
                  class="pp__stage"
                  data-s={stage.state}
                  aria-expanded={openId === stage.id}
                  aria-controls={openBoxId}
                  onclick={() => toggle(stage.id)}
                >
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
                </button>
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
            <!-- Start practice opens the inside and plays there (Codex-4mxee.11.3). -->
            <a class="pp__go" href={nextHref} onclick={(e) => startPracticeInTap(e, card, next, hosted)}>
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

        <!-- Keyed each-of-one, never an {#if} child (async mode). -->
        <div class="pp__open" id={openBoxId} hidden={!openStage}>
          {#each openStage ? [openStage] : [] as stage (stage.id)}
            <PortalStageRows {stage} hrefOf={practiceHref} />
          {/each}
        </div>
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

  .pp__stages > li {
    flex: 1 0 calc(var(--space-32) + var(--space-4));
  }

  .pp__stage {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-content: start;
    gap: var(--space-1) var(--space-2);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    border: var(--border-width) var(--border-style) var(--color-border);
    inline-size: 100%;
    block-size: 100%;
    background: none;
    color: var(--color-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .pp__stage:hover,
  .pp__stage[aria-expanded='true'] {
    background: var(--color-surface-secondary);
  }

  .pp__stage:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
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

  .pp__open {
    display: grid;
  }

  .pp__open[hidden] {
    display: none;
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

  /* ── On its world (H round P6, pfade=dark) ─────────────────────────────
     The panel is the world's box: the canvas (PathWorld) lies under every
     part of it. Its CSS ground, from the same colours (tamed further, as it
     cannot hold its light from the words), shows before the first frame and
     with no WebGL2. Dark in both themes: the panel is its own dark scope. */
  .pp[data-fade] {
    position: relative;
    isolation: isolate;
    color: var(--color-text);
    color-scheme: dark;
    background:
      radial-gradient(120% 80% at 85% 100%, color-mix(in oklab, var(--pf-g1, transparent) 60%, transparent), transparent 70%),
      radial-gradient(90% 70% at 0% 40%, color-mix(in oklab, var(--pf-g2, transparent) 45%, transparent), transparent 70%),
      var(--pf-bg, var(--color-surface));
    /* The scrim over the cover takes the world's colour as drawn (H P6b: "it
       should fade by the shader colours also"); before that, the ground's. */
    --pf-tone: var(--pf-world, var(--pf-bg, oklch(from var(--color-brand-primary) 0.2 0 h)));
  }

  /* The head paints no ground of its own (that ground met the world in a
     line); its scrim is the world's colour, as dark as the media scrim. */
  .pp[data-fade] .pp__head {
    --media-scrim: oklch(from var(--pf-tone) 0.17 min(c, 0.06) h);
    --pf-fade: var(--space-6);
    background: transparent;
  }

  /* The picture's own alpha falls away into the world, and its scrim with
     it: a mask, never a layer (round P3). On a phone the words stand at the
     head's foot, so it falls away only below them. */
  .pp[data-fade] .pp__cover,
  .pp[data-fade] .pp__head::before {
    --pf-mask: linear-gradient(
      to top,
      transparent 0,
      rgb(0 0 0 / 0.12) calc(var(--pf-fade) * 0.3),
      rgb(0 0 0 / 0.45) calc(var(--pf-fade) * 0.6),
      rgb(0 0 0 / 0.85) calc(var(--pf-fade) * 0.85),
      #000 var(--pf-fade)
    );
    -webkit-mask-image: var(--pf-mask);
    mask-image: var(--pf-mask);
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
    -webkit-mask-size: 100% 100%;
    mask-size: 100% 100%;
  }

  /* The words stand straight on the world: the body and the next practice
     let it through; the next practice keeps its shape as a ring drawn
     inside, so the panel is the same size with its world as without it. */
  .pp[data-fade] .pp__body {
    background: transparent;
  }

  .pp[data-fade] .pp__next {
    background: transparent;
    box-shadow: inset 0 0 0 var(--border-width) var(--color-border);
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

    /* Beside the body, its foot is the panel's: it falls away as far as a
       card's photograph does, and no more than 30% of it. */
    .pp[data-fade][data-pathed] .pp__head {
      --pf-fade: min(var(--space-10), 30%);
    }

    /* A cover with its own lettering (Codex-4mxee.10.2; H kit/portal.css and
       portalfade.css): shown whole above the words, falling away 18%, and
       its name below it, on the world, in the brand's colour. No scrim: no
       words of ours lie on it. (On a phone the words stand on the cover's
       band, as H's slim band, so it keeps the picture's ink.) */
    .pp[data-lettered] .pp__head {
      align-content: start;
      padding: 0;
    }

    .pp[data-lettered] .pp__head::before {
      display: none;
    }

    .pp[data-lettered] .pp__cover {
      position: static;
      z-index: auto;
      block-size: auto;
      aspect-ratio: 16 / 9;
    }

    .pp[data-lettered] .pp__words {
      padding: var(--space-5);
    }

    .pp[data-lettered] .pp__title {
      color: var(--color-heading);
    }

    .pp[data-fade][data-pathed][data-lettered] .pp__head {
      --pf-fade: 18%;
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
