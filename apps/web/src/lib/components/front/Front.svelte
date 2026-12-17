<!--
  @component Front

  The page that sells an org (Org Home epic 12, Codex-4mxee.12.1; prototype
  H round F1): at the org's own address, for visitors and for someone signed
  in who does not follow it yet. Its eight blocks in their set order (focus
  bends it once), each by its own rule, in the org's look (World first,
  Stage, Letter). Everything it decides is `front-view`'s; this only lays it
  out and owns the page's few behaviours:

  - who is looking, read AFTER load (D2's first rule: the first HTML is the
    same for everyone): the ask's words and the account corner fill in, in
    boxes already their size;
  - the ask: signed out it opens sign-up; signed in it follows, and the page
    becomes For you;
  - a free piece's 30-second preview, and the org's film, in the player;
  - the ask that follows you down, once the first screen's has gone and
    until the close's arrives;
  - a gentle rise as each block arrives, never under reduced motion.

  ONE WebGL context: the org layout draws no shader hero under the Front, so
  the world (`FrontWorld`) is the page's only canvas.
-->
<script lang="ts">
  import { flushSync, onMount, tick } from 'svelte';
  import { invalidate } from '$app/navigation';
  import { page } from '$app/state';
  import { followingStore } from '$lib/client/following.svelte';
  import { type PressSource, pressRenewal, pressSource } from '$lib/components/player/press-source';
  import { StructuredData } from '$lib/components/seo';
  import { IntroVideoModal } from '$lib/components/ui/IntroVideoModal';
  import { toast } from '$lib/components/ui/Toast';
  import { imageOf } from '$lib/front/front-data';
  import { frontHead } from '$lib/front/front-head';
  import type { FrontPerson, FrontPiece, FrontPortal, FrontTopic } from '$lib/front/front-model';
  import { offerCounts } from '$lib/front/front-model';
  import type { FrontPage } from '$lib/front/front-page';
  import { frontView, proofOf } from '$lib/front/front-view';
  import { createOrgFilmRequester } from '$lib/page-builder/film-request';
  import { requestFreePreview } from '$lib/remote/front.remote';
  import { followOrganization, requestOrgFilm } from '$lib/remote/org.remote';
  import { couldNotReach } from '$lib/utils/could-not-reach';
  import { buildContentUrl, buildJourneyUrl } from '$lib/utils/subdomain';
  import type { JourneyCardView } from '$lib/page-builder';
  import FrontBar from './FrontBar.svelte';
  import FrontClose from './FrontClose.svelte';
  import FrontFoot from './FrontFoot.svelte';
  import FrontInside from './FrontInside.svelte';
  import FrontOffer from './FrontOffer.svelte';
  import FrontPortalBlock from './FrontPortal.svelte';
  import FrontProof from './FrontProof.svelte';
  import FrontTaste from './FrontTaste.svelte';
  import FrontTop from './FrontTop.svelte';
  import FrontWho from './FrontWho.svelte';
  import FrontAsk from './FrontAsk.svelte';
  import './front.css';

  interface Props {
    front: FrontPage;
    /**
     * Drawn as a visitor sees it, whoever is signed in: the studio's preview
     * of the selling page (Codex-4mxee.12.3), opened by someone inside.
     */
    visitor?: boolean;
  }

  const { front, visitor = false }: Props = $props();

  const view = $derived(frontView(front.input));
  const proof = $derived(proofOf(front.input.settings));
  const logo = $derived(imageOf(front.org.logoUrl, [64, 64]));

  // ── Addresses ──
  const pieceHref = (p: FrontPiece) => buildContentUrl(page.url, { slug: p.slug, id: p.id });
  const portalHref = (p: FrontPortal) =>
    buildJourneyUrl(page.url, { slug: p.slug, id: p.id }, { surface: 'sales' });
  const rowHref = (row: JourneyCardView) =>
    buildJourneyUrl(page.url, { slug: row.slug, id: row.pageId }, { surface: 'sales' });
  const topicHref = (t: FrontTopic) => `/explore?category=${encodeURIComponent(t.slug)}`;
  const personHref = (p: FrontPerson) => (p.username ? `/@${p.username}` : '/creators');
  const rows = $derived(new Map(front.portalRows.map((row) => [row.pageId, row])));
  const rowOf = (p: FrontPortal) => rows.get(p.id);

  // ── The head: the same plan the page draws ──
  const head = $derived(
    frontHead({
      origin: page.url.origin,
      name: front.org.name,
      line: front.input.line,
      logoUrl: front.org.logoUrl,
      headline: view.top.headline,
      kinds: view.top.kinds,
      plan: view.top.plan,
      orgPicture: front.picture
        ? { src: front.picture.src, share: front.picture.share, alt: front.input.picture?.alt ?? '' }
        : null,
      posterShare: front.poster?.share ?? null,
      poster: front.poster,
      portals: front.input.portals,
      plans: front.input.plans,
      memberPortals: offerCounts(front.input.pieces, front.input.portals, front.input.plans)
        .memberPortals,
      portalHref,
    })
  );

  // ── Who is looking: after load, never in the first HTML ──
  let me = $state<'new' | 'signed'>('new');
  let initial = $state<string | null>(null);
  /** Hydrated: the mark a test or a probe waits for before pressing anything. */
  let ready = $state(false);
  onMount(() => {
    ready = true;
    const user = page.data.user;
    if (!user || visitor) return;
    me = 'signed';
    initial = (user.name || user.email || '?').trim().charAt(0).toUpperCase() || null;
  });

  // ── The ask, signed in: follow, and the page becomes For you ──
  let following = $state(false);
  async function follow() {
    if (following) return;
    following = true;
    followingStore.set(front.org.id, true);
    try {
      await followOrganization(front.org.id);
      // The page's load re-runs: someone inside gets For you here.
      await invalidate('app:auth');
    } catch (error) {
      followingStore.set(front.org.id, false);
      toast.error(
        'Could not follow',
        couldNotReach(error)
          ? 'The server could not be reached. Try again in a moment.'
          : error instanceof Error
            ? error.message
            : undefined
      );
    } finally {
      following = false;
    }
  }

  // ── The player: a free piece's preview, or the org's film ──
  let playing = $state<{
    title: string;
    src: PressSource;
    renew?: ReturnType<typeof pressRenewal>;
    poster: string | null;
    from: HTMLElement | null;
  } | null>(null);

  function preview(piece: FrontPiece, from: HTMLElement) {
    const src = requestFreePreview(piece.id).then((answer) => {
      if (!answer) throw new Error('This piece has no preview to play');
      return answer.previewUrl;
    });
    playing = { title: piece.title, src, poster: piece.image?.src ?? null, from };
    // Opened in the press's own tick, so the player's play() keeps the sound.
    flushSync();
  }

  function film(from: HTMLElement) {
    const f = front.film;
    if (!f) return;
    const ask = f.fullFilm ? createOrgFilmRequester(front.org.id, requestOrgFilm) : undefined;
    playing = {
      title: f.title,
      src: pressSource(f.previewUrl, ask),
      renew: pressRenewal(ask),
      poster: f.posterUrl,
      from,
    };
    flushSync();
  }

  async function closePlayer() {
    const back = playing?.from ?? null;
    playing = null;
    await tick();
    back?.focus({ preventScroll: true });
  }

  // ── The ask that follows you down, and the rise ──
  let root: HTMLElement | undefined = $state();
  let pinShown = $state(false);
  let rise = $state(false);

  $effect(() => {
    const fr = root;
    if (!fr) return;
    const firstAsk = fr.querySelector('.fr-top .fr-ask');
    const closeAsk = fr.querySelector('.fr-close');
    const seen = new Map<Element, boolean>();
    const pin = new IntersectionObserver((entries) => {
      for (const en of entries) seen.set(en.target, en.isIntersecting);
      const past =
        firstAsk !== null && !seen.get(firstAsk) && firstAsk.getBoundingClientRect().bottom < 0;
      pinShown = past && !(closeAsk && seen.get(closeAsk));
    });
    for (const el of [firstAsk, closeAsk]) if (el) pin.observe(el);

    let rising: IntersectionObserver | null = null;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      rise = true;
      rising = new IntersectionObserver(
        (entries) => {
          for (const en of entries) {
            if (!en.isIntersecting) continue;
            en.target.setAttribute('data-in', '');
            rising?.unobserve(en.target);
          }
        },
        { rootMargin: '0px 0px -8% 0px' }
      );
      // A block that streams in later is watched when it lands.
      const watch = () => {
        for (const sec of fr.querySelectorAll('.fr-sec:not([data-in])')) rising?.observe(sec);
      };
      watch();
      const later = new MutationObserver(watch);
      later.observe(fr.querySelector('.fr-main') ?? fr, { childList: true });
      return () => {
        pin.disconnect();
        rising?.disconnect();
        later.disconnect();
      };
    }
    return () => pin.disconnect();
  });

  const media = $derived(view.top.plan.media);
</script>

<svelte:head>
  <title>{head.title}</title>
  <meta name="description" content={head.description} />
  <link rel="canonical" href={head.url} />
  <meta property="og:type" content="website" />
  <meta property="og:title" content={head.title} />
  <meta property="og:description" content={head.description} />
  <meta property="og:url" content={head.url} />
  {#if head.image}
    <meta property="og:image" content={head.image.src} />
    {#if head.image.w && head.image.h}
      <meta property="og:image:width" content={String(head.image.w)} />
      <meta property="og:image:height" content={String(head.image.h)} />
    {/if}
    {#if head.image.alt}<meta property="og:image:alt" content={head.image.alt} />{/if}
  {/if}
  <meta name="twitter:card" content={head.image ? 'summary_large_image' : 'summary'} />
  {#each head.preload as p (p.media)}
    <link rel="preload" as="image" type="image/webp" fetchpriority="high" href={p.href} media={p.media} />
  {/each}
</svelte:head>

<StructuredData data={head.ld} />

<div
  bind:this={root}
  class="fr"
  data-fd={view.look}
  data-lead={view.lead}
  data-focus={view.focus}
  data-me={me}
  data-rise={rise ? '' : undefined}
  data-ready={ready ? '' : undefined}
>
  <FrontBar
    name={front.org.name}
    {logo}
    dark={view.barDark}
    ask={view.ask}
    {me}
    {initial}
    busy={following}
    onfollow={follow}
  />
  <main class="fr-main">
    <FrontTop
      {view}
      name={front.org.name}
      poster={front.poster}
      {me}
      busy={following}
      onfollow={follow}
      onfilm={film}
      onpreview={preview}
      {pieceHref}
      {portalHref}
      {topicHref}
    />
    {#each view.order as block (block)}
      {#if block === 'taste' && view.taste}
        <FrontTaste taste={view.taste} {pieceHref} onpreview={preview} />
      {:else if block === 'portal' && view.portal}
        <FrontPortalBlock portal={view.portal} {portalHref} {rowOf} {rowHref} />
      {:else if block === 'inside' && !view.folds}
        <FrontInside
          topics={front.topics}
          counts={front.input.counts}
          settings={front.input.settings}
          lead={view.lead}
          {topicHref}
        />
      {:else if block === 'who'}
        <FrontWho
          people={front.people}
          settings={front.input.settings}
          {personHref}
        />
      {:else if block === 'proof' && proof}
        <FrontProof {proof} />
      {:else if block === 'offer'}
        <FrontOffer offer={view.offer} ask={view.ask} {me} busy={following} onfollow={follow} />
      {/if}
    {/each}
    <FrontClose
      close={view.close}
      {media}
      poster={front.poster}
      ask={view.ask}
      {me}
      busy={following}
      onfollow={follow}
    />
  </main>
  <FrontFoot
    name={front.org.name}
    line={front.input.line}
    {logo}
    many={front.input.counts.people > 1}
  />
  <div class="fr-pin" data-fd={view.look} hidden={!pinShown}>
    <p class="fr-pin__w"><b>{front.org.name}</b><span>Free, no card</span></p>
    <FrontAsk
      words={view.ask}
      v={view.look === 'world' ? 'on-media' : 'primary'}
      size="md"
      {me}
      busy={following}
      onfollow={follow}
    />
  </div>
</div>

{#if playing}
  <IntroVideoModal
    open={true}
    src={playing.src}
    renew={playing.renew}
    title={playing.title}
    poster={playing.poster}
    onclose={closePlayer}
  />
{/if}
