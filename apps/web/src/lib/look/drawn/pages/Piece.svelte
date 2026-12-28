<!--
  @component A piece's own page, in the drawn look. It starts from the one
  thing to do now, on the first screen, for every kind and every state: then
  what it is, the portal it is part of, what comes after, and what goes with
  it. What is open, and what would open it, is the app's (`$lib/piece/gate`,
  `$lib/piece/opened`); only the drawing and the words are here.

    a film or a recording that is open   what plays is the page's top
    a read that is open                  its title, Read or Read on, its text,
                                         and the rest beside it
    anything that is not open yet        its picture beside the words, so the
                                         button to have it is never under the edge
-->
<script module lang="ts">
  import sheet from '../styles/piece.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { extractPlainText } from '@codex/validation/pure';
  import { tick } from 'svelte';
  import { browser } from '$app/environment';
  import { afterNavigate, invalidate } from '$app/navigation';
  import { page } from '$app/state';
  import '$lib/styles/prose.css';
  import { progressCollection, useLiveQuery } from '$lib/collections';
  import type { PlaybackProgress } from '$lib/collections/progress';
  import PayLine from '$lib/components/membership/PayLine.svelte';
  import PieceHead from '$lib/components/piece/PieceHead.svelte';
  import { hasPlayerHost, player, type PieceStream, type PlayablePiece } from '$lib/components/player/global-player.svelte';
  import PreviewPlayer from '$lib/components/player/PreviewPlayer.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import { toast } from '$lib/components/ui/Toast';
  import { type Piece, pieceOf } from '$lib/kinds/filters';
  import { reducedMotion } from '$lib/motion/view-transition';
  import { openCardPage } from '$lib/membership/card-page';
  import { orgCopy } from '$lib/org-copy/org-copy.svelte';
  import { piecesOf } from '$lib/org-copy/views/common';
  import { forYouPieceOf } from '$lib/org-copy/views/for-you';
  import { pieceGate, piecePaywall } from '$lib/piece/gate';
  import { joinSpace } from '$lib/piece/join';
  import { getPeekControls } from '$lib/piece/peek-state.svelte';
  import { resumeSeconds } from '$lib/piece/piece-page';
  import { keepReadingPlace, readTo } from '$lib/piece/reading';
  import { formatRelativeTime, formatSentenceDate, readingSeconds } from '$lib/utils/format';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { includingPlans } from '$lib/utils/plan-label';
  import { buildCreatorsUrl } from '$lib/utils/subdomain';
  import { supportMailto } from '$lib/utils/support-mailto';
  import { getDisplayThumbnail } from '$lib/utils/thumbnail';
  import { ownerName } from '$lib/utils/page-title';
  import * as m from '$paraglide/messages';
  import { saidOf, whereOf } from '../explore/been';
  import Card from '../parts/Card.svelte';
  import CardMenu from '../parts/CardMenu.svelte';
  import Failed from '../parts/Failed.svelte';
  import Icon from '../parts/Icon.svelte';
  import Photo from '../parts/Photo.svelte';
  import Row from '../parts/Row.svelte';
  import { cardOf, choicesFor, HOLDS_NOTHING, opensTo, pieceHref } from '../piece';
  import { afterThis, NEAR, nearThis, nextInPortal } from '../piece/beside';
  import Doing from '../piece/Doing.svelte';
  import type { DrawnPieceProps } from '../piece/props';
  import { keepStill, takeReadOn } from '../piece/read-on';
  import PartOf from '../piece/PartOf.svelte';
  import Read from '../piece/Read.svelte';
  import { type Act, endOf, type Had, type StepFacts, stepOf, takesSaid } from '../piece/step';
  import Step from '../piece/Step.svelte';
  import { landMove } from '../move/while-it-stands';
  import { countedWords, planHolds } from '../plan-holds';
  import { isQuiet, quietLast } from '../quiet';
  import Ending from '../player/Ending.svelte';
  import Stage from '../player/Stage.svelte';
  import { howPiece, whatIs } from '../say';
  import type { Shared } from '../share/shared';

  const { data, opened }: DrawnPieceProps = $props();
  const uid = $props.id();
  // Read while the page is made: the player's host is a context.
  const hosted = hasPlayerHost();
  /** On a phone, a card opens its piece in a sheet (`PiecePeek`), and this is that sheet's. */
  const peek = getPeekControls();
  const named = peek ? 'pcTitle' : `${uid}-h`;

  const content = $derived(data.content);
  const kind = $derived(content.contentType);
  const reads = $derived(kind === 'written');
  const image = $derived(getDisplayThumbnail(content));
  /** Its own address: on a phone it can be open over another page. */
  const href = $derived(pieceHref(page.url, content, data.org?.slug ?? ''));
  const url = $derived(new URL(href, page.url).href);
  const path = $derived(new URL(url).pathname);
  const about = $derived(extractPlainText(content.description).split(/\n{2,}/).filter(Boolean));
  /** A read's length is its author's, or how long its words take. */
  const seconds = $derived(
    content.mediaItem?.durationSeconds || (reads ? content.readingSeconds || readingSeconds(extractPlainText(data.contentBodyHtml)) : 0) || null
  );

  // ── What stands between them and it, and the one thing to do ──
  const waits = $derived(opened.access.loading);
  const paywall = $derived(piecePaywall(content, opened.plans, opened.subscription.hasSubscription));
  const gate = $derived(
    pieceGate({
      content,
      hasAccess: opened.access.hasAccess,
      accessCheckFailed: opened.access.accessCheckFailed,
      revocationReason: opened.access.revocationReason,
      withdrawnHeld: data.withdrawnHeld ?? null,
      isAuthenticated: opened.signedIn,
      requiresSubscription: opened.subscription.requiresSubscription,
      subscriptionCoversContent: opened.subscription.subscriptionCoversContent,
      paywall,
    })
  );
  const open = $derived(gate.kind === 'open');
  const holds = $derived.by<StepFacts['holds']>(() => {
    if (reads) return data.contentBodyHtml ? 'something' : data.contentBodyUnavailable ? 'unread' : 'nothing';
    return opened.access.streamingUrl ? 'something' : opened.access.accessCheckFailed ? 'unread' : 'nothing';
  });
  /** It is theirs, and here: it plays, or its words are on the page. */
  const here = $derived(open && holds === 'something');
  /** Until it is known, a piece that is anybody's is drawn as open, and any other as shut. */
  const shut = $derived(waits ? !opened.access.hasAccess : !open);
  /** Its picture stands beside the words: nothing plays or is read here, or there is nothing in it yet. */
  const beside = $derived(shut || (!reads && !content.mediaItem));

  const had = $derived.by<Had>(() => {
    if (opened.held?.bought.includes(content.id)) return 'bought';
    if (content.courseOnly || opened.held?.inPortals?.includes(content.id)) return 'portal';
    if (opened.byMembership) return 'membership';
    if (content.isTeamOnly || content.isFollowerGated || content.isTierGated) return 'open';
    return content.priceCents ? 'open' : 'free';
  });
  /** The cheapest plan that has it: the one the button names. */
  const plan = $derived(includingPlans(content.includedInTierIds ?? [], opened.plans.tiers)[0] ?? null);

  // ── Where they are in it ──
  const place = $derived(opened.access.progress);
  const rows = useLiveQuery((q) => q.from({ item: progressCollection }), undefined, { ssrData: [] as PlaybackProgress[] });
  const mine = $derived((rows.data ?? []) as PlaybackProgress[]);
  /** The same for every piece of the space, as its lists say it. */
  const where = $derived.by(() => {
    const read = browser && content.organizationId ? orgCopy.sets(content.organizationId)?.activity?.underWay : undefined;
    return whereOf(read?.ok ? read.value.items : [], mine);
  });
  const finished = $derived(new Set(mine.filter((row) => row.completed || row.practiceCompletedAt).map((row) => row.contentId)));
  const finishedWhen = $derived.by(() => {
    const row = mine.find((one) => one.contentId === content.id);
    return row?.completed ? formatRelativeTime(row.updatedAt) : null;
  });

  // ── What goes with it: from the space's own pieces, held in this browser,
  //    or what the page read of who made it ──
  let shelf = $state.raw<Piece[] | null>(null);
  $effect(() => {
    const read = opened.more;
    let live = true;
    void read.then(({ items }) => {
      if (live) shelf = items.map(pieceOf);
    });
    return () => {
      live = false;
    };
  });
  const catalogue = $derived(browser && content.organizationId ? orgCopy.sets(content.organizationId)?.catalogue : undefined);
  const all = $derived(piecesOf(catalogue) ?? shelf);
  /** Said of one plan only: with more that have it, the sentence is about all of them. */
  const planRest = $derived.by(() => {
    if (!plan || includingPlans(content.includedInTierIds ?? [], opened.plans.tiers).length > 1) return null;
    const holds = planHolds(catalogue, plan.id);
    return holds?.whole ? countedWords(holds.pieces.filter(({ id }) => id !== content.id).length, holds.portals.length, { others: true }) : null;
  });
  /** Its topics by name, the one it is most of first: as the server named them, and what is held here beside. */
  const topics = $derived.by(() => {
    const named = data.topics?.length ? data.topics : data.topic ? [data.topic] : [];
    const held = catalogue?.topics?.ok ? catalogue.topics.value : [];
    return [...named, ...held.filter(({ slug }) => of.topics.includes(slug) && !named.some((one) => one.slug === slug))];
  });
  const engravingOf = (courseId: string) =>
    (catalogue?.portals?.ok ? catalogue.portals.value.find((portal) => portal.courseId === courseId) : null)?.coverEngraving ?? null;
  /** A stranger holds nothing, and that is known. */
  const holding = $derived(opened.held ?? (opened.signedIn ? null : HOLDS_NOTHING));
  const access = $derived(holding ? ({ ok: true, value: holding } as const) : ({ ok: false } as const));
  const isOpen = (piece: Piece) => opensTo(forYouPieceOf(piece), access);
  const of = $derived({ id: content.id, contentType: kind, topics: content.categorySlugs ?? [] });
  const hrefOf = (piece: Piece) => pieceHref(page.url, forYouPieceOf(piece), data.org?.slug ?? '');
  /** Their portals, with their paths, where this browser holds them. */
  const yours = $derived(browser && content.organizationId ? orgCopy.sets(content.organizationId)?.activity?.yours : undefined);
  /** The one good thing after it: the next practice of a portal of theirs it is in, else something near it. */
  const after = $derived.by(() => {
    if (!open || beside) return null;
    const next = yours?.ok ? nextInPortal(yours.value, content.id) : null;
    if (next) {
      const { id, title, href, kind } = next;
      const listed = all?.find((piece) => piece.id === id);
      return {
        ...{ id, title, href, kind, words: `words:practice/${id}` },
        image: listed ? cardOf(forYouPieceOf(listed)).image : null,
        what: whatIs(kind, next.seconds),
        over: m.drawn_piece_next_in({ portal: next.portal }),
      };
    }
    const near = all && afterThis(of, all, isOpen, finished);
    return near && { ...cardOf(forYouPieceOf(near)), href: hrefOf(near), words: `words:piece/${near.id}`, over: m.drawn_piece_after() };
  });
  /** What waits to play after this one, while this one plays. */
  const queued = $derived(opened.upNext ? player.queue[0] : null);
  /** It is lined up, so a press plays it, and the page goes along. In a tab of its own it is a link like any other. */
  function playsIt(event: MouseEvent, id: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    player.jump(id);
  }
  /** In its topic, when every piece of the space is held; else the few the page read of who made it. */
  const inTopic = $derived(!!catalogue?.kinds && topics.length > 0);
  const near = $derived.by(() => {
    if (!all) return [];
    if (inTopic) return nearThis(of, all, isOpen, after?.id ?? null);
    return quietLast(all.filter(({ id }) => id !== content.id && id !== after?.id)).slice(0, NEAR);
  });

  const register = $derived(`/register?redirect=${encodeURIComponent(path)}`);
  const signIn = $derived(`/login?redirect=${encodeURIComponent(path)}`);
  /** Open, and nothing in it yet: that is known without asking. */
  const empty = $derived(open && !reads && !content.mediaItem);
  const step = $derived(
    waits && !empty
      ? null
      : stepOf({
          kind,
          gate,
          had,
          holds,
          place,
          length: seconds,
          finished: finishedWhen,
          signedIn: opened.signedIn,
          paywall,
          planCents: plan?.priceMonthly ?? null,
          planRest,
          portal: opened.portalPending ? undefined : opened.portal && { title: opened.portal.title, href: opened.portal.salesHref },
          next: after && { title: after.title, href: after.href },
          to: {
            pricing: `/pricing?for=${encodeURIComponent(content.slug)}&returnTo=${encodeURIComponent(path)}`,
            register,
            signIn,
            support: supportMailto('Access issue'),
          },
        })
  );

  /**
   * Asked once more at its end, of somebody it is shut to: they came by a link
   * and have read this far. Not in a phone's sheet, nor where nothing stands
   * between here and the button at the top.
   */
  const asked = $derived.by(() => {
    if (peek || waits || near.length === 0 || !step?.main) return null;
    const takes = takesSaid(gate, paywall);
    return takes ? { takes, step } : null;
  });

  let busy = $state(false);
  async function act(what: Act) {
    if (what === 'read' || what === 'again') return toText(what === 'again');
    busy = true;
    try {
      if (what === 'retry') await invalidate('app:auth');
      if (what === 'card') await openCardPage(page.url.href);
      if (what === 'join' && content.organizationId && !(await joinSpace(content.organizationId))) {
        toast.error(m.offline_could_not_reach());
      }
    } finally {
      busy = false;
    }
  }

  // ── Reading ──
  let words = $state<HTMLElement>();
  const begun = $derived(!place ? 0 : place.completed ? 1 : place.positionSeconds / (place.durationSeconds || 1));
  $effect(() => {
    if (!words || !open || !seconds) return;
    return keepReadingPlace(words, content.id, seconds);
  });
  /** To where they were in it, or to its top. */
  async function toText(top: boolean) {
    if (peek && words?.closest('[data-piece-peek]')) {
      peek.toFull();
      await tick();
    }
    const at = resumeSeconds(place);
    toPlace(top || at === null || !place ? 0 : at / place.durationSeconds, reducedMotion() ? 'instant' : 'smooth');
  }
  /** The top of the screen to this far through its words, 0 to 1. */
  function toPlace(far: number, behavior: ScrollBehavior) {
    if (!words) return;
    const sheet = peek ? words.closest('[data-piece-peek]') : null;
    const box = words.getBoundingClientRect();
    const clear = innerWidth < 1024 ? 90 : 24;
    const from = sheet ? sheet.scrollTop - sheet.getBoundingClientRect().top : scrollY;
    (sheet ?? window).scrollTo({
      top: from + box.top + (far ? readTo(box, innerHeight, far) : -clear),
      behavior,
    });
    words.focus({ preventScroll: true });
  }
  // Pressed in Carry on it opens at their place, before any of it is painted:
  // nobody sees it move. The root layout puts every new page to its top a frame
  // from now (`$lib/auth/scroll-reset-on-nav`). It has asked for that frame
  // before us, so this comes after it, and what holds the words only then.
  let letGo: (() => void) | null = null;
  afterNavigate(() => {
    letGo?.();
    letGo = null;
    // Taken at once: it is said for one page, and the next must not find it.
    const far = peek ? null : takeReadOn(content.id);
    if (far === null || !words) return;
    const frame = requestAnimationFrame(() => {
      letGo = null;
      if (!words) return;
      // Its picture and its title were on their way to the page's top.
      landMove();
      toPlace(far, 'instant');
      letGo = keepStill(words);
    });
    letGo = () => cancelAnimationFrame(frame);
  });
  $effect(() => () => letGo?.());

  // ── What plays ──
  const playable = $derived<PlayablePiece | null>(
    kind === 'written'
      ? null
      : { id: content.id, kind, title: content.title, href, poster: image, durationSeconds: seconds, line: whatIs(kind, seconds) }
  );
  const stream = $derived<PieceStream | null>(
    opened.access.streamingUrl
      ? {
          src: opened.access.streamingUrl,
          waveformUrl: opened.access.waveformUrl,
          readyVariants: opened.access.readyVariants,
          expiresAt: opened.access.expiresAt,
          captions: content.mediaItem?.captions ?? [],
          initialProgress: resumeSeconds(place) ?? 0,
          shaderPreset: content.shaderPreset ?? null,
          poster: image && getThumbnailUrl(image, kind === 'video' ? 'xl' : 'sm'),
        }
      : null
  );
  const plays = $derived(here && playable && stream ? { piece: playable, stream } : null);
  /** Theirs, with something in it: it will play here once its stream is known. */
  const soon = $derived(waits && !beside && playable ? { piece: playable, stream: null } : null);
  /** A recording's page is the room it is heard in, from the start: also while it is asked for. */
  const asks = $derived(kind === 'audio' ? soon : null);
  const stands = $derived(hosted ? (plays ?? asks) : null);
  const taste = $derived(shut && !waits ? (content.mediaItem?.hlsPreviewUrl ?? null) : null);
  let tasting = $state(false);

  /** What the other person is told of it: of the piece, and nothing of who sends it. */
  const shared = (): Shared => ({
    kind,
    title: content.title,
    about: extractPlainText(content.description),
    url,
    space: ownerName(data.org),
    picture: image,
    share: content.share,
    piece: content,
  });

  const what = $derived(whatIs(kind, seconds));
  const done = $derived(finished.has(content.id) || !!place?.completed);
  const until = $derived(data.withdrawnHeld?.by === 'subscription' ? formatSentenceDate(data.withdrawnHeld.until) : null);
</script>

<PieceHead {content} {url} titleSuffix={ownerName(data.org)} creatorName={opened.makerName} />

{#snippet picture()}
  <Photo class="pc-shut" src={image} {kind} eager sizes="(max-width: 64rem) 100vw, 40rem" travels="picture:piece/{content.id}" />
{/snippet}

{#snippet head()}
  <header class="pc-a">
    <h1 id={named} tabindex="-1" data-travels="words:piece/{content.id}">{content.title}</h1>
    <p class="pc-what">
      {#if topics.length > 0}
        {done ? m.drawn_piece_what_finished({ what }) : m.drawn_piece_what({ what })}
        {#each topics as topic, i (topic.slug)}{i > 0 ? ', ' : ''}<a class="ink-under" href="/topics/{encodeURIComponent(topic.slug)}">{topic.name}</a>{/each}.
      {:else}{done ? m.drawn_piece_finished({ what }) : `${what}.`}{/if}
    </p>
    {#if opened.makerName}
      <p class="pc-by">
        {#if opened.maker?.username}
          <a href={buildCreatorsUrl(page.url, `/${opened.maker.username}`)}>{m.drawn_piece_by({ name: opened.makerName })}</a>
        {:else}{m.drawn_piece_by({ name: opened.makerName })}{/if}
      </p>
    {/if}
    {#if data.withdrawnHeld}
      <p class="pc-note">
        {m.drawn_piece_off_sale()}
        {until ? m.drawn_piece_off_sale_until({ date: until }) : m.drawn_piece_off_sale_yours()}
      </p>
    {/if}
    {#if opened.byMembership && had === 'membership' && content.organizationId}
      <PayLine orgId={content.organizationId} where="piece" />
    {/if}
    <!-- What plays has its own button on it. -->
    {#if reads || shut || !(here || soon)}
      <Step {step} contentId={content.id} {url} {busy} onact={act} />
    {/if}
    <Doing {shared} save={opened.save} {plays} />
  </header>
{/snippet}

{#snippet partOf()}<PartOf portals={opened.portals} at={content.slug} {access} {engravingOf} />{/snippet}

<!-- A recording is heard in the dark. On its own page the ground is (`../lands.ts`); a phone's sheet is over another page's. -->
<div class="dr-page" class:in-dark={peek && kind === 'audio'}>
  <article class="dr-wrap pc" data-kind={kind} data-shut={beside ? '' : undefined} data-quiet={isQuiet(content) ? '' : undefined} aria-labelledby={named}>
    {#if !reads || shut}
      <div class="pc-stage">
        <!-- One, by its name: moving on, an {#if} would read it once more with nothing in it. -->
        {#each stands ? [stands] : [] as playing (playing.piece.id)}
          <!-- A card's picture comes to the film, or to the mark of a recording. -->
          <div class="pc-play" data-travels={kind === 'audio' ? undefined : `picture:piece/${content.id}`}>
            <Stage {...playing} {step} {...kind === 'audio' ? { head, travels: `picture:piece/${content.id}` } : {}} />
          </div>
        {:else}
          {#if taste && tasting}
            <div class="pc-play">
              {#each step ? [step] : [] as now}
                <PreviewPlayer
                  previewUrl={taste}
                  poster={image ?? undefined}
                  contentId={content.id}
                  contentTitle={content.title}
                  end={endOf(now, signIn)}
                  follow={{ following: opened.held?.following ?? false, busy, onfollow: () => act('join') }}
                  pressed
                  audio={kind === 'audio'}
                />
              {/each}
            </div>
          {:else}
            <div class="pc-shut__box">
              {@render picture()}
              {#if taste}
                <button class="pc-taste" type="button" onclick={() => (tasting = true)}><Icon name="play" />{m.piece_preview_line()}</button>
              {/if}
            </div>
          {/if}
        {/each}
      </div>
    {/if}

    <!-- A recording's page is the room it is heard in: they stand in it. -->
    {#if !(kind === 'audio' && stands)}{@render head()}{/if}

    <div class="pc-b">
      {#each about as part, i (i)}<p class="pc-d">{part}</p>{/each}
      {#if !beside}{@render partOf()}{/if}
    </div>
    {#if beside}<div class="pc-p">{@render partOf()}</div>{/if}

    {#if reads && !shut}
      <div class="pc-stage">
        {#if data.contentBodyHtml}
          <Read html={data.contentBodyHtml} {image} {begun} bind:words travels="picture:piece/{content.id}">
            <!-- What comes after it has its own place, straight under the read. -->
            {#snippet end()}<Ending after={null} leads={!!after} mark />{/snippet}
          </Read>
        {:else if data.contentBodyUnavailable}
          <Failed say={m.drawn_inside_failed_read()} />
        {/if}
      </div>
    {/if}

    {#each queued ? [queued] : [] as item (item.id)}
      <aside class="pc-n" aria-labelledby="{named}-n">
        <h2 id="{named}-n">{m.drawn_piece_up_next()}</h2>
        <a class="pc-nx" href={item.href} onclick={(event) => playsIt(event, item.id)}>
          <Photo src={item.poster} kind={item.kind} sizes="19rem" />
          <span><b>{item.title}</b>{item.line}</span>
        </a>
        {#if player.queue.length > 1}
          <button type="button" class="pc-all" onclick={() => (player.upNext = true)}><span class="ink-under">{m.drawn_rest({ count: String(player.queue.length - 1) })}</span></button>
        {/if}
      </aside>
    {:else}
      {#each after && !opened.upNext ? [after] : [] as card (card.id)}
        <aside class="pc-n" aria-labelledby="{named}-n">
          <h2 id="{named}-n">{card.over}</h2>
          <a class="pc-nx" href={card.href}>
            <Photo src={card.image} kind={card.kind} sizes="19rem" travels="picture:piece/{card.id}" />
            <span><b data-travels={card.words}>{card.title}</b>{card.what}</span>
          </a>
        </aside>
      {/each}
    {/each}
  </article>

  {#if near.length > 0}
    <div class="dr-wrap pc-near">
      <Row
        title={inTopic && topics[0] ? m.drawn_piece_more_in({ topic: topics[0].name }) : m.drawn_piece_more_from({ name: opened.makerName })}
        link={topics[0] ? { href: `/topics/${encodeURIComponent(topics[0].slug)}`, label: m.drawn_piece_all_of({ topic: topics[0].name }) } : null}
        items={near}
        key={(piece) => piece.id}
      >
        {#snippet card(piece)}
          {@const drawn = forYouPieceOf(piece)}
          {@const shown = cardOf(drawn)}
          <Card {...shown} {...saidOf(where, shown)} href={hrefOf(piece)} how={howPiece(drawn, access)}>
            {#snippet menu()}
              {#each opened.signedIn && data.org ? [data.org] : [] as org (org.id)}
                <CardMenu title={piece.title} of={() => choicesFor(drawn, hrefOf(piece), org, access)} />
              {/each}
            {/snippet}
          </Card>
        {/snippet}
      </Row>
    </div>
  {:else if all === null}
    <div class="dr-wrap pc-near" aria-hidden="true">
      <p class="pc-near__h"><Skeleton words={16} /></p>
      <div class="pc-near__w">{#each [0, 1, 2, 3] as order (order)}<Skeleton class="pc-near__c" height={null} {order} />{/each}</div>
    </div>
  {/if}

  {#each asked ? [asked] : [] as once}
    <section class="dr-wrap pc-in" aria-labelledby="{named}-in">
      <h2 id="{named}-in">{once.takes}</h2>
      <Step step={once.step} contentId={content.id} {url} {busy} onact={act} />
    </section>
  {/each}
</div>
