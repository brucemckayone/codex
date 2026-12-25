<!--
  @component InsidePractice

  One practice, inside its portal (prototype H `kit/portalspace.js`
  practiceHtml): its stage in words and the stage's gloss, its title, kind and
  length, a film or recording playing in the page (the layout's one player,
  through PlayerStage: it carries on, small, when you leave) or a reading
  reading in the page, Mark as done on your next practice only, the way on,
  what comes after it, the end of the path on its last, and Previous and the
  portal's home at its foot.

  A film or recording also counts as done when it plays to its end
  (PortalInside watches the player). The done line says so with its Undo, in
  the page, where it covers nothing.

  Its own part (the stream, the reading's text) may still be on its way: its
  box is kept, the size the stage or the reading will be, and a part that did
  not come says so with a way to ask again (never a poll).
-->
<script lang="ts">
  import PayLine from '$lib/components/membership/PayLine.svelte';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import PlayerStage from '$lib/components/player/PlayerStage.svelte';
  import { hasPlayerHost } from '$lib/components/player/global-player.svelte';
  import { resumeSeconds } from '$lib/piece/piece-page';
  import {
    doneLine,
    type InsidePath,
    type InsideView,
    kindLen,
    minutesLeft,
    nextWord,
    type Part,
    stageFull,
    thenOf,
  } from '$lib/portals/inside/model';
  import type { InsidePracticePart, InsideRead } from '$lib/portals/inside/types';
  import InsideIcon from './InsideIcon.svelte';

  interface Props {
    path: InsidePath;
    n: number;
    part: Part | null;
    /** Days away, when Welcome back is said (H `backOf`). */
    back: number | null;
    title: string;
    /** This practice's own address (the small player's way back to it). */
    selfHref: string;
    /** Its part: null while it is on its way. */
    read: InsideRead<InsidePracticePart> | null;
    /** The done line, said on this page: the practice it is about, and whether it is new. */
    just: { n: number; fresh: boolean } | null;
    orgId: string | null;
    byMembership: boolean;
    hrefOf: (view: InsideView) => string;
    onGo: (view: InsideView, event: MouseEvent) => void;
    onDone: (n: number) => void;
    onUndo: () => void;
    onRetry: () => void;
  }

  const {
    path,
    n,
    part,
    back,
    title,
    selfHref,
    read,
    just,
    orgId,
    byMembership,
    hrefOf,
    onGo,
    onDone,
    onUndo,
    onRetry,
  }: Props = $props();

  const hosted = hasPlayerHost();

  const x = $derived(path.list[n]);
  const s = $derived(path.stages[x.stage]);
  const z = $derived(path.list[n + 1] ?? null);
  const done = $derived(x.state === 'done');
  const isNext = $derived(path.next?.n === x.n);
  const isPart = $derived(part?.n === x.n);
  const left = $derived(minutesLeft(x, part));
  const media = $derived(x.kind !== 'article');
  const noun = $derived(x.kind === 'video' ? 'film' : x.kind === 'audio' ? 'recording' : 'reading');
  const meta = $derived([kindLen(x), isPart ? left : null, done ? 'Done' : null].filter(Boolean).join(' · '));
  const welcome = $derived(
    back != null && (isPart || isNext)
      ? `Welcome back. ${isPart ? `You were partway through it${left ? `: ${left}` : ''}.` : 'Here is where you were.'}`
      : null
  );
  const next = $derived(nextWord(path, x));
  /** The done line is about this practice (H: said on the page it was marked on). */
  const said = $derived(just && just.n === x.n ? just : null);

  // ── The stage: the layout's one player, drawn here ──
  const own = $derived(read?.ok ? read.value : null);
  /** Resume from where you were, past 2% and short of 95% (the piece page's rule). */
  const resumeAt = $derived(
    own && x.seconds
      ? resumeSeconds({ positionSeconds: own.initialProgressSeconds, durationSeconds: x.seconds, completed: false })
      : null
  );
</script>

{#snippet shutNote(why: 'team' | 'notReady')}
  <p class="ins-unread">This {noun} {why === 'team' ? 'is for the team. You can go on without it.' : 'is not ready yet.'}</p>
{/snippet}

<article class="ins-page ins-practice" data-kind={x.kind} data-n={x.n}>
  <header class="ins-head">
    <p class="ins-over">{stageFull(s)}</p>
    {#if s.gloss}<p class="ins-why">{s.gloss}</p>{/if}
    <h1 class="ins-title" id="insTitle" tabindex="-1">{x.title}</h1>
    <p class="ins-meta">{meta}</p>
    {#if welcome}<p class="ins-back-line">{welcome}</p>{/if}
    {#if byMembership && orgId}<PayLine {orgId} where="piece" />{/if}
  </header>

  {#if media}
    <Awaits value={read ?? PENDING}>
    {#snippet waiting()}
      <Skeleton class="ins-wait" height={null} data-kind={x.kind} data-cover={x.image ? '' : undefined} />
    {/snippet}
    {#snippet children(read)}
    {#if !read.ok}
      <p class="ins-unread" role="status">This {noun} didn't load. <button class="ins-link" type="button" onclick={onRetry}>Try again</button></p>
    {:else if read.value.shut}
      <!-- On the path, and it does not open: asking again would not help. -->
      {@render shutNote(read.value.shut)}
    {:else if read.value.streamingUrl && hosted}
      <div class="ins-stage">
        <PlayerStage
          piece={{
            id: x.contentId,
            kind: x.kind === 'video' ? 'video' : 'audio',
            title: x.title,
            href: selfHref,
            poster: x.image,
            durationSeconds: x.seconds,
            line: `${kindLen(x)}, in ${title}`,
          }}
          stream={{
            src: read.value.streamingUrl,
            waveformUrl: read.value.waveformUrl,
            readyVariants: null,
            expiresAt: null,
            captions: [],
            initialProgress: resumeAt ?? 0,
            shaderPreset: null,
            poster: x.image,
          }}
          start={{ length: x.minutes ? `${x.minutes} min` : '', resumeAt, again: false }}
          queue={[]}
          from={title}
          upNext={false}
        />
      </div>
    {:else}
      <p class="ins-unread" role="status">This {noun} isn't available to stream right now.</p>
    {/if}
    {/snippet}
    </Awaits>
  {:else}
    <Awaits value={read ?? PENDING}>
    {#snippet waiting()}
      <Skeleton class="ins-wait" height={null} data-kind="article" />
    {/snippet}
    {#snippet children(read)}
  {#if read.ok && read.value.shut}
    {@render shutNote(read.value.shut)}
  {:else if read.ok && read.value.bodyHtml}
    <!-- Rendered and sanitised on the server (renderContentBody), as the content page's. -->
    <div class="prose-content ins-read" id="insRead">{@html read.value.bodyHtml}</div>
  {:else if read.ok && !read.value.bodyUnavailable}
    <p class="ins-unread">This reading has no words yet.</p>
  {:else}
    <p class="ins-unread" role="status">This reading's text didn't load. <button class="ins-link" type="button" onclick={onRetry}>Try again</button></p>
  {/if}
    {/snippet}
    </Awaits>
  {/if}

  {#if said}
    <p class="ins-said" data-fresh={said.fresh ? '' : undefined}>
      <InsideIcon name="tick" />
      <span>{doneLine(path, x)} <button class="ins-link" type="button" data-ins="undo" onclick={onUndo}>Undo</button></span>
    </p>
  {/if}

  <div class="ins-acts">
    {#if isNext && !done}
      <button
        class="ins-btn"
        data-v={media ? 'quiet' : 'primary'}
        data-size="lg"
        type="button"
        data-ins="done:{x.n}"
        disabled={!media && read?.ok !== true}
        onclick={() => onDone(x.n)}
      >{media || own?.shut ? 'Mark as done' : 'I have read it: mark as done'}</button>
    {/if}
    {#if z && next}
      <a
        class="ins-btn"
        data-v={done ? 'primary' : 'quiet'}
        data-size="lg"
        href={hrefOf({ kind: 'practice', n: z.n })}
        data-ins="open:{z.n}"
        onclick={(e) => onGo({ kind: 'practice', n: z.n }, e)}
      >{next}<InsideIcon name="right" /></a>
    {/if}
  </div>
  {#if media && !done}
    <p class="ins-auto"><InsideIcon name="check" /><span>Your place is kept as you {x.kind === 'video' ? 'watch' : 'listen'}, and it counts as done when it ends.</span></p>
  {/if}
  {#if !done && !isNext && path.next && path.next.n < x.n}
    {@const nx = path.next}
    <p class="ins-aside">
      Your next is {nx.title}, earlier on the path.
      <a class="ins-link" href={hrefOf({ kind: 'practice', n: nx.n })} onclick={(e) => onGo({ kind: 'practice', n: nx.n }, e)}>Go to it</a>
    </p>
  {/if}
  {#if z}<p class="ins-then">{thenOf(path, x)}</p>{/if}

  {#if !z && path.finished}
    <section class="ins-end">
      <p class="ins-end__mark"><InsideIcon name="check" /></p>
      <h2 class="ins-end__title">You have walked the whole of {title}.</h2>
      <p class="ins-end__body">Come back to any practice whenever you need it. Your places are kept.</p>
      <div class="ins-acts">
        <a class="ins-btn" data-v="primary" data-size="lg" href={hrefOf({ kind: 'practice', n: 0 })} onclick={(e) => onGo({ kind: 'practice', n: 0 }, e)}><InsideIcon name="again" />Walk it again from the start</a>
        <a class="ins-btn" data-v="quiet" data-size="lg" href={hrefOf({ kind: 'home' })} onclick={(e) => onGo({ kind: 'home' }, e)}>The portal’s home</a>
      </div>
    </section>
  {/if}

  <footer class="ins-foot">
    {#if n > 0}
      <a class="ins-foot__link" href={hrefOf({ kind: 'practice', n: n - 1 })} data-ins="open:{n - 1}" onclick={(e) => onGo({ kind: 'practice', n: n - 1 }, e)}>
        <span><InsideIcon name="left" />Previous</span><b>{path.list[n - 1].title}</b>
      </a>
    {:else}
      <span></span>
    {/if}
    <a class="ins-foot__link ins-foot__link--home" href={hrefOf({ kind: 'home' })} data-ins="home" onclick={(e) => onGo({ kind: 'home' }, e)}>
      <span>The portal’s home</span><b>{title}</b>
    </a>
  </footer>
</article>
