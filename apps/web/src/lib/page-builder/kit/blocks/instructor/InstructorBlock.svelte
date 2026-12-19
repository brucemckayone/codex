<!--
  @component InstructorBlock

  The guide, with their portrait as the emotional centre. Three layouts:
    split    — portrait beside the story; Bold crops it hard to the band's
               full height, Soft arches it, Cinematic dissolves it into the
               dark; signed off with a round portrait (or the guide's
               initials), name and role, as centred is (03 X57)
    quote    — the guide's own line, large, signed with a small portrait (in
               Cinematic the portrait becomes the room's backdrop instead)
    centered — portrait, story and credentials down the middle

  Portrait, clip and signature stream on `sellPreview`; the portrait holds
  its space while they load, and a clip adds a play button. Every field the
  creator filled shows in every layout.

  The clip plays in the portrait's own frame in split and centred
  (`InlineFilm`): letterboxed in the 4/5 or square frame, Soft's arch and
  circle and Cinematic's fades lifting under the player (squared where
  Cinematic squares the portrait). The quote has no frame to play in: its
  button opens the theatre (`Watch`). Both ask for the full film where the
  server allows one (`guide`).

  NO PORTRAIT (Codex-61zsk.37): split and centered hold its place with a
  medallion, public and canvas alike — the guide's initials in the display
  face, on the section's filled scheme, in the frame every Style already
  shapes as the portrait — and the canvas asks for the photo over it. The
  quote's small sign-off portrait simply goes. With no name to draw either,
  the public page drops the portrait; where the page is looked at, its plate
  stays.
-->
<script lang="ts">
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { cappedSizes, getThumbnailSrcset } from '$lib/utils/image';
  import { featuredScheme } from '../../model/resolve';
  import { stillFocusFor } from '../../model/still-focus';
  import type { BlockProps } from '../../model/types';
  import { getKitPage } from '../../page-context';
  import ButtonRow from '../../primitives/ButtonRow.svelte';
  import Eyebrow from '../../primitives/Eyebrow.svelte';
  import Heading from '../../primitives/Heading.svelte';
  import InlineFilm from '../../primitives/InlineFilm.svelte';
  import Text from '../../primitives/Text.svelte';
  import ClipFrame from '../video/ClipFrame.svelte';
  import Watch from '../video/Watch.svelte';
  import { INSTRUCTOR_COPY } from './copy';
  import Credentials from './Credentials.svelte';
  import { guideStill, INSTRUCTOR_PROMPT, instructorDefinition } from './definition';
  import GuideQuote from './GuideQuote.svelte';
  import { initials } from '../../model/initials';
  import Signoff from './Signoff.svelte';

  const { props, section, context, edit }: BlockProps = $props();

  const page = getKitPage();
  const content = $derived(instructorDefinition.coerce(props));
  const layout = $derived(
    section.layout === 'quote' || section.layout === 'centered' ? section.layout : 'split'
  );
  const alt = $derived(content.name ? INSTRUCTOR_COPY.portraitAlt(content.name) : '');
  const watchLabel = $derived(INSTRUCTOR_COPY.watch(content.name));
  const title = $derived(content.name ?? content.heading ?? context.course.title);
  const hasCta = $derived(Boolean(content.ctaLabel || content.note));
  // What holds a missing portrait's place in split and centred.
  const monogram = $derived(layout === 'quote' ? '' : initials(content.name));
  const filled = $derived(featuredScheme(page.style, section.scheme));

  // The portrait is a media still, so it offers the three sizes its URL names,
  // at the width each layout draws it (Codex-61zsk.66): split takes 5 of 12
  // columns from 52rem (Bold and Cinematic crop it to the band's edge, so up
  // to half the window); centred is 26rem at most; quote signs off small,
  // except in Cinematic, where the portrait becomes the room from 52rem.
  const portraitSizes = $derived.by(() => {
    if (layout === 'split') return '(min-width: 52rem) 50vw, 100vw';
    if (layout === 'centered') return cappedSizes(100, '26rem');
    if (page.style === 'cinematic') return '(min-width: 52rem) 50vw, 6rem';
    return '6rem';
  });
</script>

{#snippet head(size: 'heading' | 'title')}
  {#if content.eyebrow || content.heading}
    <div class="guide__head">
      {#if content.eyebrow}<Eyebrow text={content.eyebrow} type="instructor" {edit} />{/if}
      {#if content.heading}
        <Heading
          level={section.headingLevel}
          {size}
          text={content.heading}
          type="instructor"
          field="heading"
          {edit}
        />
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet story()}
  {#if content.body}
    <Text text={content.body} type="instructor" field="body" {edit} />
  {/if}
{/snippet}

{#snippet actions()}
  {#if hasCta}
    <div class="guide__actions">
      <ButtonRow {context} section="instructor" label={content.ctaLabel} note={content.note}
        size="md" {edit} />
    </div>
  {/if}
{/snippet}

<!-- `play`: the clip's button sits on the portrait (split, centred) or beside the name (quote).
     The portrait is cropped round the point set on this page, for its still
     alone (`stillFocus`, Codex-61zsk.73). -->
{#snippet portrait(play: boolean, place: 'corner' | 'foot' = 'corner')}
  <Awaits value={context.sellPreview}>
    {#snippet waiting()}
    <div class="guide__portrait" data-layout={layout}>
      <ClipFrame ratio="var(--_ratio)" pending />
    </div>
    {/snippet}
    {#snippet children(preview)}
    {@const clip = preview?.guideClip ?? null}
    {@const still = guideStill(preview)}
    {@const focus = stillFocusFor(content.stillFocus, still)}
    {#if still || clip}
      <div class="guide__portrait" data-layout={layout}>
        <span class="lp-atmos guide__glow" aria-hidden="true"></span>
        {#if clip && play}
          <InlineFilm {clip} film="guide" label={watchLabel} {title} {edit}>
            {#snippet children(control, player)}
              <ClipFrame
                {still}
                srcset={getThumbnailSrcset(still ?? '')}
                sizes={portraitSizes}
                ratio="var(--_ratio)"
                {focus}
                {alt}
                {place}
                {player}
              >
                {@render control()}
              </ClipFrame>
            {/snippet}
          </InlineFilm>
        {:else}
          <ClipFrame
            {still}
            srcset={getThumbnailSrcset(still ?? '')}
            sizes={portraitSizes}
            ratio="var(--_ratio)"
            {focus}
            {alt}
          />
        {/if}
      </div>
    {:else if monogram}
      <div class="guide__portrait" data-layout={layout}>
        <span class="lp-atmos guide__glow" aria-hidden="true"></span>
        <ClipFrame
          ratio="var(--_ratio)"
          mark={monogram}
          scheme={filled}
          prompt={edit && play ? INSTRUCTOR_PROMPT : undefined}
        />
      </div>
    {:else if page.still || edit}
      <div class="guide__portrait" data-layout={layout} data-lp-edit-only>
        <ClipFrame ratio="var(--_ratio)" prompt={edit && play ? INSTRUCTOR_PROMPT : undefined} />
      </div>
    {/if}
    {/snippet}
  </Awaits>
{/snippet}

{#if layout === 'quote'}
  <div class="guide-quote">
    {@render head(content.quote ? 'title' : 'heading')}
    {#if content.quote}
      <div class="guide-quote__line"><GuideQuote text={content.quote} large {edit} /></div>
    {/if}
    {@render portrait(false)}
    <div class="guide-quote__by">
      <Signoff {context} name={content.name} role={content.role} {edit} />
      <Awaits value={context.sellPreview}>
        {#snippet children(preview)}
        {#if preview?.guideClip}
          <Watch clip={preview.guideClip} film="guide" label={watchLabel} {title} {edit} />
        {:else if edit && !guideStill(preview)}
          <p class="guide__prompt" data-lp-edit-only>{INSTRUCTOR_PROMPT}</p>
        {/if}
        {/snippet}
      </Awaits>
    </div>
    {#if content.body || content.credentials || hasCta}
      <div class="guide-quote__more">
        {#if content.body || hasCta}
          <div class="guide__story">{@render story()}{@render actions()}</div>
        {/if}
        {#if content.credentials}
          <!-- Soft reads this layout down the middle, where ruled columns would sit off-centre. -->
          <Credentials
            items={content.credentials}
            variant={page.style === 'soft' ? 'chips' : 'ledger'}
          />
        {/if}
      </div>
    {/if}
  </div>
{:else}
  {@const centred = layout === 'centered'}
  <div class={centred ? 'guide-centered' : 'guide-split'}>
    {@render portrait(true, centred ? 'foot' : 'corner')}
    <div class="guide__words">
      {@render head('heading')}
      {@render story()}
      {#if content.quote}<GuideQuote text={content.quote} {centred} {edit} />{/if}
      {#if content.credentials}
        <Credentials items={content.credentials} variant={centred ? 'chips' : 'ledger'} />
      {/if}
      <!-- Signed with a round portrait, not the mark (03 X57). -->
      <Signoff {context} name={content.name} role={content.role} {edit} face />
      {@render actions()}
    </div>
  </div>
{/if}

<style>
  /* ── shared ────────────────────────────────────────────────────────────── */
  .guide__head,
  .guide__words,
  .guide__story {
    display: grid;
    gap: var(--lp-stack);
    align-content: start;
  }

  .guide-split,
  .guide-quote,
  .guide-centered {
    /* From the band's edge to the content column's. */
    --_edge: max(var(--lp-gutter), calc((100cqi - var(--lp-container)) / 2));
  }

  .guide__portrait {
    --_ratio: 4 / 5;
    position: relative;
    isolation: isolate;
    min-inline-size: 0;
  }

  /* Cinematic's centred portrait is lit from behind; nowhere else. */
  .guide__glow {
    display: none;
  }

  .guide__prompt {
    margin: 0;
    color: var(--lp-ink-soft);
    font-size: var(--lp-size-small);
  }

  /* ── split ─────────────────────────────────────────────────────────────── */
  .guide-split {
    display: grid;
    gap: var(--lp-gap);
    align-items: start;
  }

  @container (min-width: 52rem) {
    .guide-split:has(> .guide__portrait, > :global(.awaits > .guide__portrait)) {
      grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
      column-gap: calc(var(--lp-gap) * 1.5);
      /* The words' share is the heading's room (louder's fit, 03 X62). */
      --lp-heading-column: calc((var(--lp-column) - var(--lp-gap) * 1.5) * 7 / 12);
    }

    /* The face stays in view while a long story scrolls past it. */
    .guide-split > .guide__portrait,
    .guide-split > :global(.awaits > .guide__portrait) {
      position: sticky;
      top: var(--space-12);
    }
  }

  /* Soft: an arched window. */
  :global(.lp[data-lp-style='soft']) .guide__portrait[data-layout='split'] :global(.lp-media) {
    border-radius:
      50% 50% var(--lp-radius-media) var(--lp-radius-media) / 40% 40% var(--lp-radius-media)
      var(--lp-radius-media);
  }

  /* Bold and Cinematic: the portrait meets the band's top on a phone, and on
     a wide band fills its whole height at the leading edge. */
  /* The band's own tracks, so no column gap: one would shift the content
     track off the column every other band lines up on. */
  :global(.lp:is([data-lp-style='bold'], [data-lp-style='cinematic'])) .guide-split {
    grid-column: bleed;
    grid-template-columns: inherit;
    column-gap: 0;
  }

  :global(.lp:is([data-lp-style='bold'], [data-lp-style='cinematic'])) .guide-split > .guide__words {
    grid-column: content;
  }

  :global(.lp:is([data-lp-style='bold'], [data-lp-style='cinematic'])) .guide-split > .guide__portrait,
  :global(.lp:is([data-lp-style='bold'], [data-lp-style='cinematic'])) .guide-split > :global(.awaits > .guide__portrait) {
    --clip-inset: var(--_edge);
    grid-column: bleed;
    margin-block-start: calc(-1 * var(--lp-pad));
  }

  :global(.lp[data-lp-style='cinematic']) .guide__portrait[data-layout='split'] :global(.lp-media) {
    border-radius: 0;
    mask-image: linear-gradient(to bottom, black 55%, transparent);
  }

  /* A film playing over a Cinematic portrait is square as the portrait is,
     and unmasked: the fade would take its controls. */
  :global(.lp[data-lp-style='cinematic']) .guide__portrait :global(.lp-film) {
    border-radius: 0;
  }

  @container (min-width: 52rem) {
    :global(.lp:is([data-lp-style='bold'], [data-lp-style='cinematic'])) .guide-split:has(> .guide__portrait, > :global(.awaits > .guide__portrait)) {
      grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
      column-gap: calc(var(--lp-gap) * 1.5);
      align-items: stretch;
      margin-block: calc(-1 * var(--lp-pad));
      padding-inline-end: var(--_edge);
      /* Across the band, less its end edge. */
      --lp-heading-column: calc((100cqi - var(--_edge) - var(--lp-gap) * 1.5) * 7 / 12);
    }

    :global(.lp:is([data-lp-style='bold'], [data-lp-style='cinematic']))
      .guide-split:has(> .guide__portrait, > :global(.awaits > .guide__portrait)) > .guide__portrait,
    :global(.lp:is([data-lp-style='bold'], [data-lp-style='cinematic']))
      .guide-split:has(> .guide__portrait, > :global(.awaits > .guide__portrait)) > :global(.awaits > .guide__portrait) {
      --_ratio: auto;
      grid-column: 1;
      position: static;
      margin-block-start: 0;
    }

    :global(.lp:is([data-lp-style='bold'], [data-lp-style='cinematic']))
      .guide-split:has(> .guide__portrait, > :global(.awaits > .guide__portrait))
      > .guide__words {
      grid-column: 2;
      align-content: center;
      padding-block: var(--lp-pad);
    }

    :global(.lp[data-lp-style='cinematic']) .guide__portrait[data-layout='split'] :global(.lp-media) {
      mask-image: linear-gradient(to right, black 50%, transparent);
    }
  }

  /* ── quote ─────────────────────────────────────────────────────────────── */
  .guide-quote {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-areas: 'head head' 'line line' 'portrait by' 'more more';
    gap: var(--lp-gap) var(--space-5);
    align-items: center;
  }

  .guide-quote:not(:has(> .guide__portrait, > :global(.awaits > .guide__portrait))) {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: 'head' 'line' 'by' 'more';
  }

  .guide-quote > .guide__head {
    grid-area: head;
  }

  .guide-quote__line {
    grid-area: line;
  }

  .guide-quote > .guide__portrait,
  .guide-quote > :global(.awaits > .guide__portrait) {
    --_ratio: 1 / 1;
    grid-area: portrait;
    inline-size: clamp(var(--space-16), 9cqi, var(--space-24));
  }

  .guide-quote__by {
    grid-area: by;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-4) var(--space-8);
  }

  .guide-quote__more {
    grid-area: more;
    display: grid;
    gap: var(--lp-gap);
    align-items: start;
  }

  @container (min-width: 52rem) {
    .guide-quote__more {
      grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
    }
  }

  /* Soft: down the middle, the portrait a circle above the name. */
  :global(.lp[data-lp-style='soft']) .guide-quote,
  :global(.lp[data-lp-style='soft']) .guide-quote:not(:has(> .guide__portrait, > :global(.awaits > .guide__portrait))) {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: 'head' 'line' 'portrait' 'by' 'more';
    justify-items: center;
    text-align: center;
  }

  /* Down the middle, the portrait and the name belong together: the quote
     and the story keep the air around them instead. */
  :global(.lp[data-lp-style='soft']) .guide-quote {
    row-gap: var(--lp-stack);
  }

  :global(.lp[data-lp-style='soft']) .guide-quote__line {
    margin-block: var(--space-2) var(--space-6);
  }

  :global(.lp[data-lp-style='soft']) .guide-quote__more {
    margin-block-start: var(--space-6);
  }

  :global(.lp[data-lp-style='soft']) .guide-quote__by {
    --signoff-align: center;
    flex-direction: column;
  }

  :global(.lp[data-lp-style='soft']) .guide-quote__more {
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    --lp-actions-align: center;
  }

  :global(.lp[data-lp-style='soft']) :is(.guide-quote, .guide-centered) :global(.lp-eyebrow) {
    justify-self: center;
  }

  :global(.lp[data-lp-style='soft']) .guide__portrait:is([data-layout='quote'], [data-layout='centered'])
    :global(.lp-media) {
    border-radius: var(--radius-full);
  }

  /* Cinematic: the portrait is the room's backdrop, dissolving toward the words. */
  @container (min-width: 52rem) {
    :global(.lp[data-lp-style='cinematic']) .guide-quote:has(> .guide__portrait, > :global(.awaits > .guide__portrait)) {
      grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
      grid-template-areas: 'head portrait' 'line portrait' 'by portrait' 'more portrait';
      column-gap: 0;
      /* The heading's room is its share (louder's fit, 03 X62). */
      --lp-heading-column: calc(var(--lp-column) * 7 / 12);
    }

    :global(.lp[data-lp-style='cinematic']) .guide-quote > .guide__portrait,
    :global(.lp[data-lp-style='cinematic']) .guide-quote > :global(.awaits > .guide__portrait) {
      --_ratio: auto;
      align-self: stretch;
      inline-size: auto;
      margin-block: calc(-1 * var(--lp-pad));
      margin-inline-end: calc(-1 * var(--_edge));
    }

    :global(.lp[data-lp-style='cinematic']) .guide__portrait[data-layout='quote'] :global(.lp-media) {
      border-radius: 0;
      mask-image: linear-gradient(to right, transparent, black 45%);
    }

    :global(.lp[data-lp-style='cinematic']) .guide-quote:has(> .guide__portrait, > :global(.awaits > .guide__portrait)) .guide-quote__more {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* ── centered ──────────────────────────────────────────────────────────── */
  .guide-centered {
    display: grid;
    justify-items: center;
    gap: var(--lp-gap);
    text-align: center;
  }

  .guide-centered .guide__words {
    justify-items: center;
    --signoff-align: center;
    --lp-actions-align: center;
  }

  .guide-centered :global(.lp-eyebrow) {
    justify-self: center;
  }

  /* A centred story never ends on a lone word (on the `p`: the app's prose
     rule sets `text-wrap` there directly). */
  .guide-centered :global(.lp-text p),
  :global(.lp[data-lp-style='soft']) .guide-quote :global(.lp-text p) {
    text-wrap: balance;
  }

  .guide-centered .guide__portrait {
    inline-size: min(100%, 20rem);
  }

  /* Room below for a play button that sits half over the portrait's foot. */
  .guide-centered .guide__portrait:has(:global(.clip__control)) {
    margin-block-end: var(--space-6);
  }

  :global(.lp[data-lp-style='bold']) .guide-centered .guide__portrait {
    --_ratio: 1 / 1;
    inline-size: min(100%, 26rem);
  }

  :global(.lp[data-lp-style='soft']) .guide-centered .guide__portrait {
    --_ratio: 1 / 1;
    inline-size: min(100%, 17rem);
  }

  :global(.lp[data-lp-style='cinematic']) .guide-centered .guide__portrait {
    inline-size: min(100%, 24rem);
  }

  :global(.lp[data-lp-style='cinematic']) .guide__portrait[data-layout='centered'] :global(.lp-media) {
    border-radius: 0;
    mask-image: radial-gradient(closest-side, black 62%, transparent);
  }

  :global(.lp[data-lp-style='cinematic']) .guide-centered .guide__glow {
    display: block;
    inset: 10%;
    --lp-atmos-strength: 0.45;
  }
</style>
