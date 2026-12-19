<!--
  @component PortalSalesPage

  A portal's own sales page (Codex-4mxee.10.2; prototype H rounds P1 to P5b,
  `kit/portalpage.js` portalPage, in its decided form: `ppage=chapters`,
  `pchap=story`, `pform=glance`, `pshade=cover`, `pdesk=window`,
  `pcta=price`, `pground=film`, `pworld=own`, `pfirst=mixed`, `plock=always`).

  The whole window, dark like a film, on the portal's own world. The
  creator's words are its chapters, one screen each at least, locked by the
  browser's own scroll snapping (nothing takes the scroll over). A bar at the
  top: Back, where you are, Skip to the price, and the pause. Down the side on
  a desktop, every chapter. At the foot, the quiet button: the price it leads
  with, which takes you to the price, and which steps aside where the price is
  on screen or anything lies under it.

  What it keeps from H's fixes: what a Read more opens grows downward and
  nothing above or beside it moves (P4's bug a, `holdPlace`/`keepPlace`); the
  quiet button covers nothing (bugs b and c, `underCheck`, `quietRoom`); the
  browser's scroll anchoring is off; the chapter on screen is read from the
  boxes as they are now (`here`); on a touch screen a chapter is the screen at
  its smallest and the world the screen at its largest, so the page holds
  still as Safari's bars come and go (P5b, `fitScreens`). A clip plays muted
  and looped only on its own screen, only while the page moves; the pause
  holds the world and the clips and says so; under reduced motion the world
  is drawn once and each clip is its poster.
-->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { afterNavigate, goto } from '$app/navigation';
  import { shaderTone } from '$lib/components/ui/ShaderHero/shader-tone';
  import type { PortalWorldId } from '$lib/components/ui/PortalWorld/world-model';
  import type { FullFilm } from '$lib/page-builder/kit/page-context';
  import type { SalesFilm, SellPreview } from '$lib/page-builder/render/types';
  import { arcAt } from '$lib/portals/sales/arc';
  import type { Chapter, Lead } from '$lib/portals/sales/chapters';
  import { setMore } from './more-context';
  import SalesChapter from './SalesChapter.svelte';
  import SalesWorld from './SalesWorld.svelte';
  import './portal-page-frame.css';
  import './portal-page.css';

  interface Props {
    chapters: Chapter[];
    lead: Lead | null;
    world: PortalWorldId;
    /** The cover its world takes its colours from. */
    cover: string | null;
    title: string;
    sellPreview: Promise<SellPreview | null>;
    requestFilm?: (film: SalesFilm) => Promise<FullFilm | null>;
    checkout: (pathId: string | null) => string;
    builder: ((sectionId: string | null) => string) | null;
    /** Where Back goes when the page was opened from outside (a link, a new tab). */
    backHref: string;
  }

  const { chapters, lead, world, cover, title, sellPreview, requestFilm, checkout, builder, backHref }: Props = $props();

  const KIND: Record<Chapter['kind'], string> = {
    film: 'hero',
    ache: 'problem',
    turn: 'transformation',
    stage: 'curriculum',
    feel: 'benefits',
    reel: 'preview',
    guide: 'instructor',
    proof: 'testimonials',
    faq: 'faq',
    price: 'pricing',
  };

  let root: HTMLElement | undefined = $state();
  let scroller: HTMLDivElement | undefined = $state();
  let active = $state(0);
  let still = $state(false);
  let listOpen = $state(false);
  let under = $state(false);
  /** The dock's height over the last chapter (it comes back there), else 0. */
  let dockRoom = $state(0);
  let touch = $state(false);
  let drawn = $state(false);
  let reduce = $state(false);
  let vars = $state<Record<string, string>>({});
  let quietH = $state(0);
  let screen = $state<{ w: number; small: number; large: number } | null>(null);
  let cameFrom: URL | null = null;

  const priceAt = $derived(chapters.findIndex((c) => c.kind === 'price'));
  const here = $derived(chapters[active] ?? chapters[0]);
  const arc = $derived(arcAt(chapters, active));
  const away = $derived(here?.kind === 'price' || under);
  const hasClips = $derived(chapters.some((c) => c.kind === 'reel'));
  const stillLabel = $derived(
    still
      ? hasClips
        ? 'Let the light and the clips move'
        : 'Let the light move'
      : hasClips
        ? 'Pause the moving light and the clips'
        : 'Pause the moving light'
  );
  const style = $derived(
    Object.entries({
      ...vars,
      '--pp-quiet-h': `${quietH}px`,
      '--pp-dock-room': `${dockRoom}px`,
      ...(screen ? { '--pp-screen': `${screen.small}px`, '--pp-world-h': `${screen.large}px` } : {}),
    })
      .map(([k, v]) => `${k}:${v}`)
      .join(';')
  );

  afterNavigate(({ from }) => {
    cameFrom = from?.url ?? null;
  });

  /* ── Which chapter is on screen: the one covering most of it, from the boxes as they are now ── */
  function placeNow(): void {
    if (!scroller) return;
    const s = scroller.getBoundingClientRect();
    let best = active;
    let most = -1;
    for (const ch of scroller.querySelectorAll<HTMLElement>('.pp-ch')) {
      const r = ch.getBoundingClientRect();
      const v = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top);
      const i = Number(ch.dataset.i);
      if (v > most + 0.5 || (Math.abs(v - most) <= 0.5 && i === active)) {
        most = v;
        best = i;
      }
    }
    if (best !== active) active = best;
  }

  /* ── Go to a chapter: the person's own command, so it moves smoothly (at once under reduced motion) ── */
  function go(i: number): void {
    listOpen = false;
    const ch = scroller?.querySelector<HTMLElement>(`.pp-ch[data-i="${i}"]`);
    if (!scroller || !ch) return;
    scroller.scrollTo({ top: ch.offsetTop, behavior: reduce ? 'instant' : 'smooth' });
    setTimeout(() => ch.focus({ preventScroll: true }), reduce ? 0 : 480);
  }

  function goBack(event: MouseEvent): void {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    if (cameFrom && cameFrom.origin === location.origin) history.back();
    else void goto(backHref);
  }

  /* ── Nothing moves when something opens (P4's answers, bug a) ── */
  interface Kept {
    ch: HTMLElement | null;
    y: number;
    view: number;
  }
  function holdPlace(control: HTMLElement): Kept {
    const ch = control.closest<HTMLElement>('.pp-ch');
    const kept: Kept = { ch, y: control.getBoundingClientRect().top, view: scroller?.scrollTop ?? 0 };
    if (!ch || ch.hasAttribute('data-held')) return kept;
    const flow = [...ch.children].filter((k) => k.getClientRects().length && getComputedStyle(k).position !== 'absolute');
    if (!flow.length) return kept;
    const top = ch.getBoundingClientRect().top;
    ch.style.setProperty('--pp-held', `${Math.min(...flow.map((k) => k.getBoundingClientRect().top)) - top}px`);
    for (const row of ch.querySelectorAll<HTMLElement>('.ps-stage__one, .pp-guide, .pp-film, .pp-price')) {
      if (getComputedStyle(row).alignItems !== 'center') continue;
      const t = row.getBoundingClientRect().top;
      row.setAttribute('data-held-row', '');
      for (const k of row.children) (k as HTMLElement).style.setProperty('--pp-held-m', `${k.getBoundingClientRect().top - t}px`);
    }
    ch.setAttribute('data-held', '');
    return kept;
  }
  function release(ch: HTMLElement): void {
    ch.removeAttribute('data-held');
    ch.style.removeProperty('--pp-held');
    for (const row of ch.querySelectorAll<HTMLElement>('[data-held-row]')) {
      row.removeAttribute('data-held-row');
      for (const k of row.children) (k as HTMLElement).style.removeProperty('--pp-held-m');
    }
  }
  function keepPlace(control: HTMLElement, opened: boolean, kept: Kept): void {
    const s = scroller;
    if (!s) return;
    if (opened) {
      if (s.scrollTop !== kept.view) s.scrollTop = kept.view;
    } else {
      const dy = control.getBoundingClientRect().top - kept.y;
      if (Math.abs(dy) > 0.5) s.scrollTop = Math.max(kept.ch ? kept.ch.offsetTop : 0, s.scrollTop + dy);
    }
    if (kept.ch && !kept.ch.querySelector('[data-ps-more][aria-expanded="true"], details[data-pp-opened][open]')) release(kept.ch);
    requestAnimationFrame(underCheck);
  }
  setMore({
    before: (control) => holdPlace(control),
    after: (control, opened, kept) => keepPlace(control, opened, kept as Kept),
  });

  /* ── The quiet button covers nothing (P4's answers, bugs b and c) ── */
  let restTimer = 0;
  function underCheck(): void {
    clearTimeout(restTimer);
    if (!root || !scroller) return;
    placeNow();
    const cta = root.querySelector<HTMLElement>('.pp-cta');
    const q = cta?.querySelector<HTMLElement>('.pp-quiet');
    let v = false;
    if (cta && q && !cta.hidden && document.activeElement !== q) {
      const r = q.getBoundingClientRect();
      const dy = Number.parseFloat(String(getComputedStyle(cta).translate).split(' ')[1] ?? '') || 0;
      const g = 6;
      const B = { l: r.left - g, r: r.right + g, t: r.top - dy - g, b: r.bottom - dy + g };
      const hit = (x: DOMRect) =>
        x.width > 0 && x.height > 0 && Math.min(x.right, B.r) > Math.max(x.left, B.l) && Math.min(x.bottom, B.b) > Math.max(x.top, B.t);
      const seen = (e: Element) => e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true });
      for (const ch of scroller.querySelectorAll<HTMLElement>('.pp-ch')) {
        if (v) break;
        const cr = ch.getBoundingClientRect();
        if (cr.bottom <= B.t || cr.top >= B.b) continue;
        v = [...ch.querySelectorAll('button, summary, a[href], .ps-media, .pp-guide__pic, .pp-quotes__mark')].some(
          (e) => !e.closest('.pp-film__pic') && hit(e.getBoundingClientRect()) && seen(e)
        );
        if (v) break;
        const walker = document.createTreeWalker(ch, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n && !v; n = walker.nextNode()) {
          const parent = n.parentElement;
          if (!n.textContent?.trim() || !parent || !hit(parent.getBoundingClientRect()) || !seen(parent)) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          v = [...range.getClientRects()].some(hit);
        }
      }
    }
    under = v;
  }
  const underSoon = (ms = 140) => {
    clearTimeout(restTimer);
    restTimer = window.setTimeout(underCheck, ms);
  };
  function quietRoom(): void {
    const q = root?.querySelector<HTMLElement>('.pp-quiet');
    quietH = q && lead ? Math.ceil(q.offsetHeight) : 0;
  }

  /* ── A phone held still (P5b): the chapters are the screen at its smallest, the world at its largest ── */
  const TOUCH = '(hover: none) and (pointer: coarse)';
  function fitScreens(): boolean {
    touch = matchMedia(TOUCH).matches;
    if (!touch || !scroller || !root) {
      screen = null;
      return true;
    }
    const h = scroller.clientHeight;
    if (!h) return false;
    const [small = h, large = h] = [...root.querySelectorAll<HTMLElement>('.pp-units i')].map((i) => i.offsetHeight || h);
    const turned = !screen || screen.w !== innerWidth;
    const most = innerWidth > innerHeight ? Math.min(window.screen.width, window.screen.height) : Math.max(window.screen.width, window.screen.height);
    screen = turned
      ? { w: innerWidth, small: Math.min(h, small), large: Math.max(h, large, most || 0) }
      : { w: innerWidth, small: Math.min(screen?.small ?? h, h), large: Math.max(screen?.large ?? h, h) };
    return turned;
  }

  /* ── The clips: muted and looped on their own screen only, while the page moves ── */
  function clips(): void {
    if (!scroller) return;
    const moving = !reduce && !still && !document.hidden;
    for (const v of scroller.querySelectorAll<HTMLVideoElement>('video')) {
      const mine = moving && v.closest('.pp-ch')?.hasAttribute('data-here');
      if (mine) {
        if (v.paused) v.play()?.catch(() => {});
      } else if (!v.paused) v.pause();
    }
  }

  /** The words on screen, and the list down the side, that the world keeps its light from. */
  function words(): Element[] {
    if (!scroller) return [];
    const s = scroller.getBoundingClientRect();
    const out: Element[] = [];
    for (const ch of scroller.querySelectorAll('.pp-ch')) {
      if (out.length >= 3) break;
      const r = ch.getBoundingClientRect();
      if (r.bottom <= s.top || r.top >= s.bottom) continue;
      const first = ch.firstElementChild;
      if (first) out.push(first);
    }
    const list = root?.querySelector('#ppList');
    if (list) {
      const cs = getComputedStyle(list);
      if (cs.display !== 'none' && cs.visibility !== 'hidden' && cs.backgroundColor === 'rgba(0, 0, 0, 0)') out.push(list);
    }
    return out;
  }

  $effect(() => {
    void active;
    void still;
    clips();
  });

  // The last chapter: the phone's dock comes back over the page, with room kept for it.
  const last = $derived(active === chapters.length - 1);
  $effect(() => {
    const back = last;
    const html = document.documentElement;
    html.toggleAttribute('data-spp-dock', back);
    const dock = document.querySelector<HTMLElement>('.dock:has(> .dock__nav)');
    if (!dock) return;
    dock.toggleAttribute('inert', !back);
    const frame = requestAnimationFrame(() => {
      const r = dock.getBoundingClientRect();
      dockRoom = back && r.height > 0 ? Math.max(0, Math.round(innerHeight - r.top)) : 0;
    });
    return () => {
      cancelAnimationFrame(frame);
      dock.removeAttribute('inert');
    };
  });

  $effect(() => {
    void lead;
    void active;
    tick().then(() => {
      quietRoom();
      underSoon(60);
    });
  });

  onMount(() => {
    const html = document.documentElement;
    html.setAttribute('data-spp', '');
    // What it covers is out of reach while it is open: Tab never leaves the page (H).
    const inerted: Element[] = [];
    for (let el: Element | null = root ?? null; el && el !== document.body; el = el.parentElement) {
      for (const sibling of el.parentElement?.children ?? []) {
        if (sibling === el || sibling.hasAttribute('inert') || sibling.matches('script, style, link')) continue;
        sibling.setAttribute('inert', '');
        inerted.push(sibling);
      }
    }
    // The app's own moving background stands still under the page: it is covered.
    const letGo = shaderTone.hold();
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    reduce = motion.matches;
    const onMotion = () => {
      reduce = motion.matches;
      clips();
    };
    motion.addEventListener('change', onMotion);
    fitScreens();

    const s = scroller;
    const observer = s ? new IntersectionObserver(placeNow, { root: s, threshold: [0, 0.25, 0.5, 0.75, 1] }) : null;
    if (s && observer) for (const ch of s.querySelectorAll('.pp-ch')) observer.observe(ch);

    // A clip that starts itself (its player) while it should not: held.
    const onPlay = (e: Event) => {
      const v = e.target;
      if (!(v instanceof HTMLVideoElement)) return;
      const mine = !reduce && !still && !document.hidden && v.closest('.pp-ch')?.hasAttribute('data-here');
      if (!mine) v.pause();
    };
    // A question, or a stage's practices, opens as a Read more does: held where it stands.
    const onSummary = (e: MouseEvent) => {
      const summary = (e.target as Element | null)?.closest('summary');
      const details = summary?.parentElement;
      if (!summary || !s?.contains(summary) || !(details instanceof HTMLDetailsElement)) return;
      const opening = !details.open;
      const kept = holdPlace(summary);
      details.toggleAttribute('data-pp-opened', opening);
      details.addEventListener('toggle', () => keepPlace(summary, opening, kept), { once: true });
    };
    const onScroll = () => underSoon();
    const onToggle = () => requestAnimationFrame(underCheck);
    s?.addEventListener('play', onPlay, true);
    s?.addEventListener('click', onSummary, true);
    s?.addEventListener('scroll', onScroll, { passive: true });
    s?.addEventListener('scrollend', underCheck);
    s?.addEventListener('toggle', onToggle, true);
    const onResize = () => {
      if (fitScreens() && s) for (const ch of s.querySelectorAll<HTMLElement>('.pp-ch[data-held]')) release(ch);
      quietRoom();
      underCheck();
    };
    addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', clips);
    document.fonts?.ready.then(() => {
      quietRoom();
      underCheck();
    });
    placeNow();
    underSoon(200);

    return () => {
      html.removeAttribute('data-spp');
      html.removeAttribute('data-spp-dock');
      for (const el of inerted) el.removeAttribute('inert');
      letGo();
      motion.removeEventListener('change', onMotion);
      observer?.disconnect();
      s?.removeEventListener('play', onPlay, true);
      s?.removeEventListener('click', onSummary, true);
      s?.removeEventListener('scroll', onScroll);
      s?.removeEventListener('scrollend', underCheck);
      s?.removeEventListener('toggle', onToggle, true);
      removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', clips);
      clearTimeout(restTimer);
    };
  });

  function onKey(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    if (listOpen) {
      event.stopPropagation();
      listOpen = false;
      root?.querySelector<HTMLElement>('[data-pp-list]')?.focus();
    }
  }
</script>

{#snippet back()}
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14.5 6-6 6 6 6" /></svg>
{/snippet}
{#snippet down()}
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9.5 6 6 6-6" /></svg>
{/snippet}
{#snippet play()}
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a.6.6 0 0 0 .9.5l10.2-6.5a.6.6 0 0 0 0-1L8.9 5a.6.6 0 0 0-.9.5z" /></svg>
{/snippet}
{#snippet pause()}
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1" /><rect x="13.5" y="5" width="4" height="14" rx="1" /></svg>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
  bind:this={root}
  id="pp"
  class="spp"
  data-theme="dark"
  data-ground="film"
  data-mode="sell"
  data-chap="story"
  data-form="glance"
  data-shade="cover"
  data-lock="always"
  data-world={world}
  data-canvas={drawn ? '' : undefined}
  data-still={still ? '' : undefined}
  data-touch={touch ? '' : undefined}
  data-at={here?.id}
  data-last={last ? '' : undefined}
  data-quiet-away={away ? '' : undefined}
  data-quiet-under={under ? '' : undefined}
  data-covers-page={last ? undefined : ''}
  aria-labelledby="ppTitle"
  onkeydown={onKey}
>
  <div class="pp-in" data-org-brand {style}>
    <SalesWorld
      {world}
      {cover}
      name={`A portal's page: ${title}`}
      {arc}
      {still}
      {words}
      onpaint={(next) => (vars = next)}
      ondrawn={() => (drawn = true)}
    />
    <div class="pp-glow" aria-hidden="true" style:--pp-depth={arc.depth.toFixed(3)} style:--pp-dawn={arc.dawn.toFixed(3)}></div>

    <header class="pp-top">
      <div class="pp-top__row">
        <a class="pp-icon" href={backHref} aria-label="Back" data-pp-close onclick={goBack}>
          {@render back()}
        </a>
        <button
          class="pp-where"
          type="button"
          data-pp-list
          aria-expanded={listOpen}
          aria-controls="ppList"
          onclick={() => (listOpen = !listOpen)}
        >
          <span class="pp-where__n">{active + 1} of {chapters.length}</span>
          <span class="pp-where__name">{here?.name}</span>
          {@render down()}
        </button>
        <button class="pp-skip" type="button" data-pp-go="price" onclick={() => go(priceAt)}>
          <span class="pp-skip__long">Skip to the price</span><span class="pp-skip__short" aria-hidden="true">The price</span>
        </button>
        <button
          class="pp-icon"
          type="button"
          data-pp-still
          hidden={reduce}
          aria-pressed={still}
          aria-label={stillLabel}
          onclick={() => (still = !still)}
        >
          {#if still}{@render play()}{:else}{@render pause()}{/if}
        </button>
      </div>
      <ol class="pp-segs" aria-hidden="true">
        {#each chapters as c, i (c.id)}
          <li data-i={i} data-on={i === active ? '' : undefined} data-past={i < active ? '' : undefined} data-price={c.kind === 'price' ? '' : undefined}></li>
        {/each}
      </ol>
    </header>

    <nav class="pp-list" id="ppList" aria-label="Chapters" hidden={!listOpen}>
      <ol>
        {#each chapters as c, i (c.id)}
          <li>
            <button type="button" data-pp-go={c.id} data-i={i} aria-current={i === active ? 'true' : undefined} onclick={() => go(i)}>{c.name}</button>
          </li>
        {/each}
      </ol>
    </nav>

    <div class="pp-scroll" tabindex="-1" bind:this={scroller}>
      {#each chapters as c, i (c.id)}
        <section
          class="pp-ch"
          id="pp-ch-{c.id}"
          tabindex="-1"
          data-ch={c.id}
          data-kind={KIND[c.kind]}
          data-scheme="atmosphere"
          data-i={i}
          data-stage={c.kind === 'stage' ? '' : undefined}
          data-here={i === active ? '' : undefined}
          aria-label={c.name}
        >
          <SalesChapter chapter={c} {sellPreview} {requestFilm} {checkout} {builder} onnext={() => go(Math.min(active + 1, chapters.length - 1))} />
        </section>
      {/each}
      <i class="pp-end" aria-hidden="true"></i>
    </div>

    <div class="pp-cta" hidden={!lead}>
      <button class="pp-quiet" type="button" data-pp-go="price" onclick={() => go(priceAt)}>
        <b>{lead?.label}</b><span>{lead?.second ?? ''}</span>
      </button>
    </div>
    <div class="pp-units" aria-hidden="true"><i></i><i></i></div>
  </div>
</section>
