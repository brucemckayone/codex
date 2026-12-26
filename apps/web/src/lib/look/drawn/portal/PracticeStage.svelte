<!--
  @component One practice's own part: its film or recording in the app's one
  player, or its words, as on the piece's own page (`../piece/Read.svelte`).
  It may still be on its way (its box stands), it may not have been read (it
  says so, and asks again for this part alone), it may be shut to this person
  (it says why, and asking again would not help), and it may hold nothing yet.

  A read keeps its place until it is done. Where its words are here as they
  come, the page opens at it (`../piece/at-place`). Words that come later never move
  the page: the way to their place is a press, over the words.
-->
<script lang="ts">
  import { extractPlainText } from '@codex/validation/pure';
  import { untrack } from 'svelte';
  import { progressCollection } from '$lib/collections';
  import { hasPlayerHost } from '$lib/components/player/global-player.svelte';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import { reducedMotion } from '$lib/motion/view-transition';
  import { resumeSeconds } from '$lib/piece/piece-page';
  import { keepReadingPlace } from '$lib/piece/reading';
  import type { InsidePractice } from '$lib/portals/inside/model';
  import type { InsidePracticePart, InsideRead } from '$lib/portals/inside/types';
  import { formatDurationHuman, readingSeconds } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import Failed from '../parts/Failed.svelte';
  import Read from '../piece/Read.svelte';
  import Stage from '../player/Stage.svelte';
  import { whatIs } from '../say';
  import { opensAt, toPlace } from '../piece/at-place';

  interface Props {
    practice: InsidePractice;
    /** Its part: null while it is on its way. */
    read: InsideRead<InsidePracticePart> | null;
    /** The portal's name: where it plays from. */
    title: string;
    /** This practice's own address. */
    href: string;
    onagain: () => void;
    /** A read's last line has been on the screen. */
    onread: () => void;
  }

  const { practice: x, read, title, href, onagain, onread }: Props = $props();
  const hosted = hasPlayerHost();

  const failed = $derived(
    x.kind === 'video'
      ? m.drawn_inside_failed_film()
      : x.kind === 'audio'
        ? m.drawn_inside_failed_recording()
        : m.drawn_inside_failed_read()
  );
  const forTeam = $derived(
    x.kind === 'video'
      ? m.drawn_inside_team_film()
      : x.kind === 'audio'
        ? m.drawn_inside_team_recording()
        : m.drawn_inside_team_read()
  );
  const notReady = $derived(
    x.kind === 'video'
      ? m.drawn_inside_not_ready_film()
      : x.kind === 'audio'
        ? m.drawn_inside_not_ready_recording()
        : m.drawn_inside_no_words()
  );
  /** About as many lines as it will have, by its reading time, down to the end of a screen. */
  const lines = $derived(Math.min(14, Math.max(4, Math.round((x.seconds ?? 0) / 3))));
  const resumeAt = $derived(
    read?.ok && x.seconds
      ? resumeSeconds({ positionSeconds: read.value.initialProgressSeconds, durationSeconds: x.seconds, completed: false })
      : null
  );

  // ── A read, and where they are in it ──
  const done = $derived(x.state === 'done');
  const html = $derived(read?.ok ? read.value.bodyHtml : null);
  const length = $derived(html ? x.seconds || readingSeconds(extractPlainText(html)) : 0);
  // This browser's own place, as it was when they came: from then on it moves with them. Asked of the
  // store itself, for a live query is empty until its component stands. None here: the server's counts.
  const came = untrack(() => progressCollection?.state.get(x.contentId)?.positionSeconds ?? 0);
  const had = $derived(length && read?.ok ? Math.min(1, Math.max(came, read.value.initialProgressSeconds) / length) : 0);
  // As they came, both: done in here, what is over the words stays, so the words do not move.
  const [wasDone, wasHere] = untrack(() => [done, !!read?.ok]);
  const place = $derived(wasDone ? undefined : opensAt(had));
  let words = $state<HTMLElement>();
  // Its id alone: a place that is saved makes the practice anew, and keeping it again would save it again, without end.
  const id = $derived(x.contentId);
  const offered = $derived(!!place && !wasHere);
  /** They are in the words: taken to their place, or gone down them. Until then the place they had stands. */
  let within = $state(false);
  $effect(() => {
    if (!words || !length || done || (offered && !within)) return;
    return keepReadingPlace(words, id, length);
  });

  function readOn(event: MouseEvent) {
    toPlace((event.currentTarget as HTMLElement).closest('.pa-st'), reducedMotion() ? 'instant' : 'smooth');
    words?.focus({ preventScroll: true });
    within = true;
  }

  function lastLine(node: Element) {
    const seen = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) onread();
    });
    seen.observe(node);
    return () => seen.disconnect();
  }
</script>

<!-- Before the words are here it is the browser that scrolls, or somebody passing the bones; a new page is put to its top. -->
<svelte:window onscroll={() => { if (words && scrollY > 4) within = true; }} />

<Awaits value={read ?? PENDING}>
  {#snippet waiting()}
    {#if x.kind === 'article'}
      <div class="rd" aria-hidden="true">
        {#if x.image}<Skeleton class="rd__p" width={null} height={null} />{/if}
        <div class="pa-wait pa-wait--read">
          {#each { length: lines } as _, i (i)}<Skeleton width={i % 4 === 3 ? '62%' : '100%'} order={i} />{/each}
        </div>
      </div>
    {:else if !x.seconds}
      <!-- No length is known of it: most often there is nothing in it yet, and that is one line. -->
      <p class="dr-quiet" aria-hidden="true"><Skeleton words={30} /></p>
    {:else}
      <Skeleton class="pa-wait pa-wait--{x.kind}" height={null} data-cover={x.image ? '' : undefined} />
    {/if}
  {/snippet}
  {#snippet children(part)}
    {#if !part.ok}
      <Failed say={failed} {href} {onagain} />
    {:else if part.value.shut}
      <p class="dr-quiet">{part.value.shut === 'team' ? forTeam : notReady}</p>
    {:else if x.kind === 'article'}
      {#if part.value.bodyHtml}
        <div data-far={place}>
          {#if offered}<button class="dr-btn pa-on" type="button" onclick={readOn}>{m.drawn_step_read_on()}</button>{/if}
          <Read html={part.value.bodyHtml} image={x.image} begun={done ? 1 : had} bind:words travels="picture:piece/{x.contentId}" />
        </div>
        <i class="pa-end" aria-hidden="true" {@attach lastLine}></i>
      {:else if part.value.bodyUnavailable}
        <Failed say={failed} {href} {onagain} />
      {:else}
        <p class="dr-quiet">{notReady}</p>
      {/if}
    {:else if part.value.streamingUrl && hosted}
      <div class="pa-play">
        <Stage
          piece={{
            id: x.contentId,
            kind: x.kind,
            title: x.title,
            href,
            poster: x.image,
            durationSeconds: x.seconds,
            line: whatIs(x.kind, x.seconds),
          }}
          stream={{
            src: part.value.streamingUrl,
            waveformUrl: part.value.waveformUrl,
            readyVariants: null,
            expiresAt: null,
            captions: [],
            initialProgress: resumeAt ?? 0,
            shaderPreset: null,
            poster: x.image,
          }}
          start={{ length: formatDurationHuman(x.seconds), resumeAt, again: false }}
          queue={[]}
          from={title}
          leads
        />
      </div>
    {:else}
      <p class="dr-quiet">{notReady}</p>
    {/if}
  {/snippet}
</Awaits>
