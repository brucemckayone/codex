<!--
  @component Inside a portal, its own page: its rings, large, and beside them
  the one practice to do now, the whole path as a list, and one button. Each
  dot is a practice. A mouse that points at one is told what it is; a finger
  cannot point first and press after, so its first press says which one it is
  and brings its button below, a second opens it, and it can slide from dot
  to dot.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { browser } from '$app/environment';
  import { page } from '$app/state';
  import PayLine from '$lib/components/membership/PayLine.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import { orgCopy } from '$lib/org-copy/org-copy.svelte';
  import { stageName } from '$lib/portals/inside/model';
  import type { Walk } from '$lib/portals/inside/walk.svelte';
  import { ownerName } from '$lib/utils/page-title';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import Engraving from '../parts/Engraving.svelte';
  import { numberWord } from '../say';
  import ShareButton from '../share/ShareButton.svelte';
  import type { Shared } from '../share/shared';
  import LiveRings from './LiveRings.svelte';
  import PathList from './PathList.svelte';
  import { kindWords, ringsOf } from './words';

  interface Props {
    walk: Walk;
    course: { id: string; slug: string; title: string; lede: string | null };
    orgId: string | null;
    /** It was finished once, and practices have been added since. */
    more: boolean;
    /** A finish is being told over the page: the rings do not tell it too. */
    calm: boolean;
    /** Open practice `n` and begin it, in the press. */
    onstart: (n: number, event: MouseEvent) => void;
    /** Show the finish again. */
    onsee: () => void;
  }

  const { walk, course, orgId, more, calm, onstart, onsee }: Props = $props();
  const uid = $props.id();

  const path = $derived(walk.path);
  const part = $derived(walk.part);
  const about = $derived(walk.about);
  /** It as the space's own list has it: how it is sold, and its card. */
  const listed = $derived(browser && orgId ? orgCopy.sets(orgId)?.catalogue?.portals : undefined);
  const card = $derived(listed?.ok ? (listed.value.find((portal) => portal.courseId === course.id) ?? null) : null);
  /**
   * What the page says of it comes after the page. Its line and its picture
   * are most often in this browser already, from the cards that led here:
   * they stand there from the start, and nothing moves when the rest comes.
   */
  const known = $derived.by(() => {
    if (about) return { kicker: about.kicker, engraving: about.engraving, cover: about.cover };
    return card ? { kicker: card.kicker, engraving: card.coverEngraving, cover: card.coverImageUrl } : null;
  });
  const nextAt = $derived(path.next && part?.n === path.next.n ? part.pct / 100 : 0);

  /** The dot they have pressed, from 0; and the one they point at. */
  let picked = $state<number | null>(null);
  let near = $state<number | null>(null);
  // What is picked is picked until the path moves on.
  $effect(() => {
    void path.done;
    picked = null;
  });
  const one = $derived((picked === null ? path.next : path.list[picked]) ?? null);
  const over = $derived.by(() => {
    if (!one) return '';
    const stage = stageName(path.stages[one.stage]);
    if (one.state === 'done') return m.drawn_inside_done_in({ stage });
    if (one.state === 'later') return m.drawn_inside_later_in({ stage });
    return path.done > 0 || part ? m.drawn_portal_next_in({ stage }) : m.drawn_inside_first_in({ stage });
  });
  const verb = $derived.by(() => {
    if (!one) return '';
    if (one.state === 'done') return m.drawn_inside_again();
    if (part?.n === one.n) return m.drawn_portal_carry();
    return one.kind === 'article' ? m.for_you_path_start_reading() : m.for_you_path_start();
  });

  /** Of the page that sells it: this one is only for whoever is in it. */
  const shared = (): Shared => ({
    kind: 'portal',
    title: card?.title ?? course.title,
    about: card?.tagline ?? course.lede,
    url: new URL(buildJourneyUrl(page.url, { slug: card?.slug ?? course.slug, id: course.id }, { surface: 'sales' }), page.url).href,
    space: ownerName(page.data.org),
    picture: card?.coverImageUrl ?? about?.cover ?? null,
    portal: card,
  });

  // ── The dots ──
  let stand = $state<HTMLElement>();
  let note = $state<HTMLElement>();
  let told = $state<{ n: number; x: number; y: number } | null>(null);
  const toldOne = $derived(told && (path.list[told.n] ?? null));

  const dotOf = (target: EventTarget | null): number | null => {
    const dot = target instanceof Element ? target.closest<SVGElement>('.pr-bead') : null;
    return dot?.dataset.n ? Number(dot.dataset.n) - 1 : null;
  };

  /** Say what a dot is, beside it: over it, or under it where there is no room. */
  async function tell(n: number, dot: Element) {
    if (told?.n === n) return;
    told = { n, x: -9999, y: 0 };
    await tick();
    const hit = dot.querySelector('.hit')?.getBoundingClientRect();
    const room = stand?.getBoundingClientRect();
    if (!hit || !room || !note || told?.n !== n) return;
    const { offsetWidth: w, offsetHeight: h } = note;
    const x = hit.left + hit.width / 2 - room.left;
    const y = hit.top + hit.height / 2 - room.top;
    told = {
      n,
      x: Math.max(0, Math.min(room.width - w, x - w / 2)),
      y: hit.top - h - 24 < 8 ? y + 24 : y - h - 24,
    };
  }

  function dots(node: HTMLElement) {
    let finger = false;
    let sliding: number | null = null;
    let slid = false;
    /** The dot a finger has been told about: only a press on that one opens it. */
    let heard: number | null = null;
    const off = new AbortController();
    const on = <K extends keyof HTMLElementEventMap>(name: K, act: (event: HTMLElementEventMap[K]) => void) =>
      node.addEventListener(name, act, { signal: off.signal });

    on('click', (event) => {
      const n = dotOf(event.target);
      if (n === null) return;
      if (!finger) {
        walk.go({ kind: 'practice', n }, event);
        return;
      }
      event.preventDefault();
      const open = picked === n && heard === n && !slid;
      picked = heard = n;
      if (open) onstart(n, event);
    });
    on('pointerdown', (event) => {
      finger = event.pointerType !== 'mouse';
      slid = false;
      sliding = finger && dotOf(event.target) !== null ? event.pointerId : null;
    });
    on('pointermove', (event) => {
      if (event.pointerId !== sliding) return;
      const n = dotOf(document.elementFromPoint(event.clientX, event.clientY));
      if (n === null || n === picked) return;
      slid = true;
      picked = heard = n;
    });
    const lift = () => {
      sliding = null;
    };
    on('pointerup', lift);
    on('pointercancel', lift);
    on('pointerover', (event) => {
      if (event.pointerType !== 'mouse') return;
      const n = dotOf(event.target);
      near = n;
      const dot = event.target instanceof Element ? event.target.closest('.pr-bead') : null;
      if (n !== null && dot) void tell(n, dot);
      else told = null;
    });
    on('pointerleave', () => {
      near = null;
      told = null;
    });
    return () => off.abort();
  }

  /** A name in the list lights its dot. */
  function names(node: HTMLElement) {
    const off = new AbortController();
    node.addEventListener(
      'pointerover',
      (event) => {
        if (event.pointerType !== 'mouse') return;
        const row = event.target instanceof Element ? event.target.closest<HTMLElement>('.pw-p') : null;
        near = row?.dataset.n ? Number(row.dataset.n) - 1 : null;
      },
      { signal: off.signal }
    );
    node.addEventListener('pointerleave', () => (near = null), { signal: off.signal });
    return () => off.abort();
  }
</script>

<article class="pt dr-wrap" aria-labelledby="{uid}-h">
  <header class="pt-h">
    <h1 id="{uid}-h" tabindex="-1" data-travels="words:portal/{course.id}">{course.title}</h1>
    {#if known?.kicker}<p class="pt-k">{known.kicker}</p>
    {:else if !known && !walk.aboutSettled}<p class="pt-k" aria-hidden="true"><Skeleton words={24} /></p>{/if}
    {#if course.lede}<p class="pt-l">{course.lede}</p>{/if}
    {#if about?.guide}<p class="pt-g">{m.drawn_inside_guide({ name: about.guide })}</p>{/if}
    {#if about?.byMembership && orgId}<PayLine {orgId} where="piece" />{/if}
  </header>

  <div class="pt-r">
    <div class="pt-s" bind:this={stand}>
      {#if path.total > 0}
        <div class="pt-rings" data-travels="drawing:portal/{course.id}" {@attach dots}>
          <LiveRings
            stages={ringsOf(path)}
            next={path.next ? path.next.n + 1 : null}
            at={nextAt}
            whole={path.finished}
            {calm}
            href={(n) => walk.hrefOf({ kind: 'practice', n: n - 1 })}
            label={m.drawn_inside_label({ title: course.title, done: String(path.done), total: String(path.total) })}
            picked={picked === null ? null : picked + 1}
            near={near === null ? null : near + 1}
          />
        </div>
      {/if}
      {#if told && toldOne}
        <p class="pr-tip" aria-hidden="true" bind:this={note} style:left="{told.x}px" style:top="{told.y}px">
          <b>{toldOne.n + 1}. {toldOne.title}</b>
          <span>
            {toldOne.state === 'done'
              ? m.drawn_practice_done({ what: kindWords(toldOne, part) })
              : toldOne.state === 'next'
                ? m.drawn_practice_next({ what: kindWords(toldOne, part) })
                : kindWords(toldOne, part)}
          </span>
        </p>
      {/if}
      {#if known?.engraving || known?.cover}
        <div class="pt-e"><Engraving engraving={known.engraving} cover={known.cover} on="dark" sizes="(max-width: 64rem) 100vw, 40rem" /></div>
      {/if}
    </div>
  </div>

  <div class="pt-w">
    <div aria-live="polite">
      {#if one}
        <section class="pt-n" aria-labelledby="{uid}-n">
          {#if more && picked === null}<p class="pt-more">{m.drawn_inside_more_now()}</p>{/if}
          <p>{over}</p>
          <h2 id="{uid}-n" data-s={one.state}><i class="pw-b" aria-hidden="true">{one.n + 1}</i><span>{one.title}</span></h2>
          <p>{kindWords(one, part)}</p>
          <a class="dr-btn" href={walk.hrefOf({ kind: 'practice', n: one.n })} onclick={(event) => onstart(one.n, event)}>{verb}</a>
        </section>
      {:else if path.finished}
        <section class="pt-n" aria-labelledby="{uid}-n">
          <h2 id="{uid}-n">{m.drawn_inside_round()}</h2>
          <p>{path.total === 1 ? m.drawn_inside_round_say_one() : m.drawn_inside_round_say({ count: numberWord(path.total) })}</p>
          <div class="pt-b">
            <a class="dr-btn" href="/portals">{m.drawn_inside_others()}</a>
            <button class="mo__q" type="button" onclick={onsee}>{m.drawn_inside_see_again()}</button>
          </div>
        </section>
      {:else}
        <p class="pt-n">{m.drawn_inside_empty()}</p>
      {/if}
    </div>
    {#if path.total > 0}
      <nav class="pt-p" aria-label={m.drawn_inside_path()} {@attach names}>
        <PathList {path} {part} {near} level={3} hrefOf={walk.hrefOf} onGo={walk.go} />
      </nav>
    {/if}
    <!-- Off the space's list it has no page to send anybody to. -->
    {#if card || !listed?.ok}
      <div class="pt-b"><ShareButton class="mo__q" {shared}>{m.drawn_share_this({ what: m.drawn_share_portal() })}</ShareButton></div>
    {/if}
  </div>
</article>
