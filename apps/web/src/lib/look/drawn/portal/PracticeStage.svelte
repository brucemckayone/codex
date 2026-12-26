<!--
  @component One practice's own part: its film or recording in the app's one
  player, or its words. It may still be on its way (its box stands), it may
  not have been read (it says so, and asks again for this part alone), it may
  be shut to this person (it says why, and asking again would not help), and
  it may hold nothing yet.
-->
<script lang="ts">
  import PlayerStage from '$lib/components/player/PlayerStage.svelte';
  import { hasPlayerHost } from '$lib/components/player/global-player.svelte';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import { resumeSeconds } from '$lib/piece/piece-page';
  import { underATitle } from '$lib/piece/reading';
  import type { InsidePractice } from '$lib/portals/inside/model';
  import type { InsidePracticePart, InsideRead } from '$lib/portals/inside/types';
  import { formatDurationHuman } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import Failed from '../parts/Failed.svelte';
  import { whatIs } from '../say';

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

  function lastLine(node: Element) {
    const seen = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) onread();
    });
    seen.observe(node);
    return () => seen.disconnect();
  }
</script>

<Awaits value={read ?? PENDING}>
  {#snippet waiting()}
    {#if x.kind === 'article'}
      <div class="pa-wait pa-wait--read" aria-hidden="true">
        {#each { length: lines } as _, i (i)}<Skeleton width={i % 4 === 3 ? '62%' : '100%'} order={i} />{/each}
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
        <!-- Rendered and sanitised on the server (renderContentBody), as the piece's own page. -->
        <div class="prose-content dr-read">{@html underATitle(part.value.bodyHtml)}</div>
        <i class="pa-end" aria-hidden="true" {@attach lastLine}></i>
      {:else if part.value.bodyUnavailable}
        <Failed say={failed} {href} {onagain} />
      {:else}
        <p class="dr-quiet">{notReady}</p>
      {/if}
    {:else if part.value.streamingUrl && hosted}
      <div class="pa-play">
        <PlayerStage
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
          upNext={false}
        />
      </div>
    {:else}
      <p class="dr-quiet">{notReady}</p>
    {/if}
  {/snippet}
</Awaits>
