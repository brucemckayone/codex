<!--
  @component PortalStageRows

  One stage's practices, as a pressed stage opens them under Your portal's
  card (prototype H, kit/portal.js `stageRows` and `row`; Codex-4mxee.10.6).

  - Over the list: "Stage II, Listening · its gloss"; past six practices, how
    many and how many done.
  - A row per practice: its mark (a tick when walked, a dot when next, its
    number still to come), its name, kind and length, and its verb: Again,
    Start (Read for an article), or Open. Each opens the practice inside the
    portal.
  - Past six practices the list keeps six rows' height and scrolls inside,
    opening at the next practice with the row before it showing, faded where
    more hide (H's `fitLong` and `edges`).
-->
<script lang="ts">
  import { CheckIcon } from '$lib/components/ui/Icon';
  import type {
    PortalPathPractice,
    PortalPathStage,
  } from '$lib/for-you/portal-path';
  import { formatDurationHuman } from '$lib/utils/format';
  import * as m from '$paraglide/messages';

  interface Props {
    stage: PortalPathStage;
    /** Where a practice opens: inside its portal. */
    hrefOf: (practice: PortalPathPractice) => string;
  }

  const { stage, hrefOf }: Props = $props();

  /** H's LONG_LIST: past this many the list scrolls inside. */
  const LONG_LIST = 6;
  const long = $derived(stage.practices.length > LONG_LIST);

  const KIND = {
    video: m.content_type_video,
    audio: m.content_type_audio,
    written: m.content_type_article,
  } as const;

  const metaOf = (practice: PortalPathPractice) =>
    [
      KIND[practice.contentType](),
      practice.seconds ? formatDurationHuman(practice.seconds) : null,
    ]
      .filter(Boolean)
      .join(' · ');

  const goOf = (practice: PortalPathPractice) =>
    practice.state === 'done'
      ? m.for_you_path_row_again()
      : practice.state === 'next'
        ? practice.contentType === 'written'
          ? m.for_you_path_row_read()
          : m.for_you_path_row_start()
        : m.for_you_path_row_open();

  const over = $derived(
    [
      m.for_you_path_stage_open({ numeral: stage.numeral, name: stage.name }),
      stage.gloss,
    ]
      .filter(Boolean)
      .join(' · ')
  );

  /** Which ends of a long list have more past them (H's `edges`). */
  function edgesOf(list: HTMLElement) {
    const more: string[] = [];
    if (list.scrollTop > 2) more.push('start');
    if (list.scrollTop + list.clientHeight < list.scrollHeight - 2) more.push('end');
    list.dataset.edge = more.join(' ');
  }

  /** A long list opens at the next practice, a row above it showing. */
  function fitLong(list: HTMLOListElement) {
    const next = list.querySelector<HTMLElement>('[data-s="next"]')?.parentElement;
    const first = list.firstElementChild as HTMLElement | null;
    if (next && first) {
      list.scrollTop = Math.max(0, next.offsetTop - first.offsetTop - next.offsetHeight);
    }
    edgesOf(list);
    const onScroll = () => edgesOf(list);
    list.addEventListener('scroll', onScroll, { passive: true });
    return () => list.removeEventListener('scroll', onScroll);
  }
</script>

<div class="psr">
  <p class="psr__over">{over}</p>
  {#if long}
    <span class="psr__count">
      {m.for_you_path_stage_many({ total: String(stage.total), done: String(stage.done) })}
    </span>
    <ol
      class="psr__rows"
      data-long
      aria-label={m.for_you_path_stage_list({ total: String(stage.total) })}
      {@attach fitLong}
    >
      {@render rows()}
    </ol>
  {:else}
    <ol class="psr__rows">{@render rows()}</ol>
  {/if}
</div>

{#snippet rows()}
  {#each stage.practices as practice (practice.contentId)}
    <li>
      <a class="psr__row" data-s={practice.state} href={hrefOf(practice)}>
        <span class="psr__mark">
          {#if practice.state === 'done'}
            <CheckIcon size={16} />
          {:else if practice.state === 'next'}
            <span class="psr__dot"></span>
          {:else}
            <b>{practice.n + 1}</b>
          {/if}
        </span>
        <span class="psr__words">
          <b>{practice.title}</b>
          <span>{metaOf(practice)}</span>
        </span>
        <span class="psr__go">{goOf(practice)}</span>
      </a>
    </li>
  {/each}
{/snippet}

<style>
  .psr {
    display: grid;
    gap: var(--space-2);
  }

  .psr__over {
    margin: 0;
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    color: var(--color-text-secondary);
  }

  .psr__count {
    display: block;
    margin-block: calc(-1 * var(--space-1)) var(--space-2);
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .psr__rows {
    display: grid;
    gap: var(--space-0-5);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Six rows and a half: the half says there is more. */
  .psr__rows[data-long] {
    max-block-size: calc(6.5 * (var(--space-12) + var(--space-0-5)));
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
  }

  /* `data-edge` is written by `fitLong` as the list scrolls, never in the
     markup, so the compiler cannot see it: `:global()` keeps the masks (a
     plain attribute selector here is pruned as unused). */
  .psr__rows[data-long]:global([data-edge~='end']) {
    mask-image: linear-gradient(to bottom, #000 calc(100% - var(--space-10)), transparent);
  }

  .psr__rows[data-long]:global([data-edge~='start']) {
    mask-image: linear-gradient(to top, #000 calc(100% - var(--space-10)), transparent);
  }

  .psr__rows[data-long]:global([data-edge='start end']) {
    mask-image: linear-gradient(
      to bottom,
      transparent,
      #000 var(--space-10),
      #000 calc(100% - var(--space-10)),
      transparent
    );
  }

  .psr__row {
    display: grid;
    grid-template-columns: var(--space-8) minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-3);
    min-block-size: var(--space-12);
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-md);
    color: var(--color-text);
    text-decoration: none;
  }

  .psr__row:hover {
    background: var(--color-surface-secondary);
  }

  .psr__row:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .psr__row[data-s='next'] {
    background: var(--color-interactive-subtle);
  }

  .psr__mark {
    display: grid;
    place-items: center;
    inline-size: var(--space-7);
    block-size: var(--space-7);
    border-radius: var(--radius-full);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    color: var(--color-text-secondary);
    font-size: var(--text-xs);
  }

  .psr__mark b {
    font-weight: var(--font-medium);
  }

  .psr__row[data-s='done'] .psr__mark {
    border-color: var(--color-interactive);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
  }

  .psr__row[data-s='next'] .psr__mark {
    border: var(--border-width-thick) solid var(--color-interactive);
  }

  .psr__dot {
    inline-size: var(--space-2);
    block-size: var(--space-2);
    border-radius: var(--radius-full);
    background: var(--color-interactive);
  }

  .psr__words {
    display: grid;
    gap: calc(var(--space-0-5) / 2);
    min-inline-size: 0;
  }

  .psr__words b {
    font-weight: var(--font-medium);
    line-height: var(--leading-snug);
  }

  .psr__words span {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .psr__row[data-s='done'] .psr__words b {
    color: var(--color-text-secondary);
  }

  .psr__go {
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-interactive);
  }
</style>
