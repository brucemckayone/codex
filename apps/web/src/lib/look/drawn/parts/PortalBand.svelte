<!--
  @component The dark band: a portal this person is in, seen from outside. Its
  rings, what is next and one way on, and its stages; press a stage and its
  practices open under it, one stage at a time.

  With no path (it is closed to them, or it was not read) the band stands
  without rings or stages and says why, so it never claims what it did not
  read.
-->
<script lang="ts">
  import { hasPlayerHost } from '$lib/components/player/global-player.svelte';
  import type { PortalPathPractice, PortalPathStage } from '$lib/for-you/portal-path';
  import type { ForYouPortal } from '$lib/for-you/types';
  import { startPracticeHref, startPracticeInTap } from '$lib/portals/inside/start';
  import { formatDurationHuman } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import type { Closed } from '../closed';
  import { saidOf } from '../explore/been';
  import { been } from '../explore/been.svelte';
  import { holdsWords, type Kind, whatIs } from '../say';
  import Engraving from './Engraving.svelte';
  import Icon from './Icon.svelte';
  import Line from './Line.svelte';
  import PortalRings from './PortalRings.svelte';

  interface Props {
    card: ForYouPortal;
    /** Its inside. */
    href: string;
    /** How far they are in the next practice, 0 to 1. */
    at?: number;
    level?: 2 | 3;
    eager?: boolean;
    /** Their only one: no list above it says how far they are, so it does. */
    alone?: boolean;
    /** What it says when it is closed to them now (`../closed`); null when it is not. Never left out. */
    closed: Closed | null;
  }

  const { card, href, at = 0, level = 3, eager = false, alone = false, closed }: Props = $props();
  const uid = $props.id();
  // Read while the band is made: the player's host is a context.
  const hosted = hasPlayerHost();

  // This browser's rows alone, as its rings and its button are (`at`).
  const mine = been();
  /** What a practice is, or what is left of one they have begun. */
  const what = (id: string, kind: Kind, seconds: number | null) =>
    saidOf(mine.where, { id, kind, what: whatIs(kind, seconds) }).what;

  /** More stages than this: the one they are in, the one before and the one after. */
  const MOST = 4;

  const path = $derived(closed ? null : card.path);
  const next = $derived(path?.next ?? null);
  /** Where it leads: inside, or the way back in. Nowhere, when nothing may be offered. */
  const way = $derived(closed ? (closed.offer?.href ?? null) : href);
  const stages = $derived.by(() => {
    const all = path?.stages ?? [];
    if (all.length <= MOST) return all;
    const now = all.findIndex((stage) => stage.state === 'now');
    const middle = Math.min(all.length - 2, Math.max(1, now < 0 ? 1 : now));
    return all.slice(middle - 1, middle + 2);
  });

  const why = $derived(
    closed ? closed.say : card.noPath === 'failed' ? m.for_you_path_failed() : null
  );
  const far = $derived.by(() => {
    if (path) return null;
    if (card.status === 'completed') return m.for_you_portal_finished();
    if (card.status === 'not-started') {
      return card.practiceCount > 0 ? holdsWords(card.practiceCount, card.stageCount) : null;
    }
    return m.for_you_portal_practices({ done: String(card.completedPractices), total: String(card.totalPractices) });
  });

  /** "1 of 4 practices done, about 20 min to go." */
  const howFar = $derived.by(() => {
    if (!alone || !path || !path.next || path.done === 0) return null;
    const done = { done: String(path.done), total: String(path.total) };
    return path.minutesLeft
      ? m.drawn_path_left({ ...done, time: formatDurationHuman(path.minutesLeft * 60) })
      : m.drawn_path_done(done);
  });

  /** The stage that is open, if any. */
  let openId = $state<string | null>(null);

  const stageWords = (stage: PortalPathStage) =>
    stage.total === 0
      ? m.drawn_stage_empty()
      : stage.done === stage.total
        ? m.drawn_stage_done()
        : m.drawn_stage_some({ done: String(stage.done), total: String(stage.total) });

  function practiceWords(practice: PortalPathPractice): string {
    if (practice.state === 'done') {
      return m.drawn_practice_done({ what: whatIs(practice.contentType, practice.seconds) });
    }
    const said = what(practice.contentId, practice.contentType, practice.seconds);
    return practice.state === 'next' ? m.drawn_practice_next({ what: said }) : said;
  }

  const verb = (practice: PortalPathPractice) =>
    practice.state === 'done' ? m.for_you_path_row_again() : practice.state === 'next' ? m.for_you_path_row_start() : m.for_you_path_row_open();

  /** Start and Again play in the tap, as the button does; Open only opens. */
  function pressRow(event: MouseEvent, practice: PortalPathPractice) {
    if (practice.state === 'later') return;
    startPracticeInTap(
      event,
      card,
      { ...practice, durationSeconds: practice.seconds, thumbnailUrl: null },
      hosted
    );
  }

  function keys(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !openId) return;
    event.stopPropagation();
    const id = openId;
    openId = null;
    document.getElementById(`${uid}-s-${id}`)?.focus();
  }
</script>

<div class="ps-box">
  <article class="ps-b in-dark" class:ps-b--st={stages.length > 0} class:ps-b--bare={!path}>
    <div class="ps-a"><Engraving engraving={card.coverEngraving} cover={card.coverImageUrl} on="dark" {eager} /></div>
    {#if path && path.total > 0}
      <a class="ps-r" {href} tabindex="-1" aria-hidden="true" data-travels="drawing:portal/{card.courseId}"><PortalRings {path} width={330} {at} /></a>
    {/if}
    <div class="ps-w">
      <svelte:element this={`h${level}`} class="ps-t" data-travels="words:portal/{card.courseId}">{#if way}<a href={way}>{card.title}</a>{:else}{card.title}{/if}</svelte:element>
      {#if howFar}<p class="ps-n ps-far">{howFar}</p>{/if}
      {#if next}
        <p class="ps-n">{m.drawn_portal_next_in({ stage: next.stageName })}</p>
        <p class="ps-name">{next.title}</p>
        <p class="ps-n">{what(next.contentId, next.contentType, next.durationSeconds)}</p>
        <a
          class="dr-btn"
          href={startPracticeHref(card, next)}
          onclick={(event) => startPracticeInTap(event, card, next, hosted)}
        >
          {at > 0 ? m.drawn_portal_carry() : next.contentType === 'written' ? m.for_you_path_start_reading() : m.for_you_path_start()}<span class="hid">{m.drawn_portal_of({ title: card.title })}</span>
        </a>
      {:else}
        {#if path && path.total > 0}<p class="ps-n">{m.drawn_portal_done()}</p>{/if}
        {#if far}<p class="ps-n">{far}</p>{/if}
        {#if why}<p class="ps-n" role={card.noPath === 'failed' ? 'status' : undefined}>{why}</p>{/if}
        {#if closed?.offer?.how}<p class="ps-n"><b>{closed.offer.how}.</b></p>{/if}
        {#if way}<a class="dr-btn" href={way}>
          {closed ? m.drawn_portals_back() : path ? m.drawn_portal_back_in() : m.drawn_portal_open()}<span class="hid">{m.drawn_portal_of({ title: card.title })}</span>
        </a>{/if}
      {/if}
    </div>
    {#if path && stages.length > 0}
      <div class="ps-sw" role="presentation" onkeydown={keys}>
        <ol class="ps-st" style:--n={stages.length} aria-label={path.stages.length > MOST ? m.drawn_stages_some() : m.for_you_path_stages()}>
          {#each stages as stage (stage.id)}
            {@const open = openId === stage.id}
            <li>
              <button
                class="ps-sb"
                type="button"
                id="{uid}-s-{stage.id}"
                aria-expanded={open}
                aria-controls={open ? `${uid}-o` : undefined}
                onclick={() => (openId = open ? null : stage.id)}
              >
                <b>{stage.name}<Icon name="down" /></b>
                {#if stage.gloss}<span>{stage.gloss}</span>{/if}
                <Line at={stage.total ? stage.done / stage.total : 0} />
                <small>{#if stage.total > 0 && stage.done === stage.total}<Icon name="check" />{/if}{stageWords(stage)}</small>
              </button>
              {#if open && stage.practices.length > 0}
                <ol class="ps-o" id="{uid}-o" aria-label={stage.name}>
                  {#each stage.practices as practice (practice.contentId)}
                    <li>
                      <a href={startPracticeHref(card, practice)} data-s={practice.state} onclick={(event) => pressRow(event, practice)}>
                        <i class="ps-m" aria-hidden="true">{practice.n + 1}</i>
                        <span><b>{practice.title}</b><small>{practiceWords(practice)}</small></span>
                        <span class="ps-v ink-under">{verb(practice)}</span>
                      </a>
                    </li>
                  {/each}
                </ol>
              {/if}
            </li>
          {/each}
        </ol>
        {#if path.stages.length > MOST}
          <a class="ps-all" {href}><span class="ink-under">{m.drawn_stages_all({ count: String(path.stages.length) })}</span><span class="hid">{m.drawn_portal_of({ title: card.title })}</span></a>
        {/if}
      </div>
    {/if}
  </article>
</div>
