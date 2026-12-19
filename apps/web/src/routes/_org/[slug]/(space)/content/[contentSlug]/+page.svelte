<!--
  @component ContentDetailPage (Org)

  Thin wrapper around ContentDetailView for the org content detail route.
  Handles page-specific concerns: hydration, purchase form with use:enhance,
  and org-specific data derivations.

  Uses SvelteKit streaming: content + contentBodyHtml are awaited (SEO + first paint),
  while relatedContent and accessAndProgress are streamed as bare promises.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { enhance } from '$app/forms';
  import { afterNavigate, goto, invalidate } from '$app/navigation';
  import { navigating, page } from '$app/state';
  import { purchaseOutcome } from '$lib/utils/could-not-reach';
  import * as m from '$paraglide/messages';
  import { ContentDetailView } from '$lib/components/content';
  import PieceCard from '$lib/components/kinds/PieceCard.svelte';
  import PieceMaker from '$lib/components/piece/PieceMaker.svelte';
  import PiecePortals from '$lib/components/piece/PiecePortals.svelte';
  import PieceTop from '$lib/components/piece/PieceTop.svelte';
  import PayLine from '$lib/components/membership/PayLine.svelte';
  import { player } from '$lib/components/player/global-player.svelte';
  import UpNextList from '$lib/components/player/UpNextList.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import { pieceOf } from '$lib/kinds/filters';
  import {
    backWord,
    moreFromMaker,
    NOBODY_ACCESS,
    portalRows,
    savedOf,
  } from '$lib/piece/piece-page';
  import type { PieceMakerInfo } from '$lib/server/piece';
  import { formatPrice } from '$lib/utils/format';
  import { cappedSizes } from '$lib/utils/image';
  import { buildCreatorsUrl, buildJourneyUrl } from '$lib/utils/subdomain';
  import { useSubscriptionContext } from '$lib/utils/subscription-context.svelte';
  import type { AccessRevocationReason } from '$lib/server/content-detail';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
    form: { sessionUrl?: string; checkoutError?: string } | null;
  }

  const { data, form }: Props = $props();

  // Read directly from server load. Do NOT seed contentCollection from this
  // single-item payload — the global ['content'] queryKey is shared with
  // /explore, and a 1-item write here causes /explore to render only the
  // most recently visited content for the rest of the session.
  const content = $derived(data.content);

  let purchasing = $state(false);
  /** The last buy press could not reach the server: said in the page's own error box. */
  let purchaseUnreachable = $state(false);

  /** Feature flag from org layout — when false, subscription UI is hidden */
  const enableSubscriptions = $derived(data.enableSubscriptions ?? true);

  // Subscription context — shared composable (see
  // `$lib/utils/subscription-context.svelte.ts`). Handles the two-layer
  // promise-seeded + live-collection-override pattern and the stale-promise
  // guard when navigating between content items.
  const subscription = useSubscriptionContext(() => ({
    subscriptionContext: data.subscriptionContext,
    organizationId: data.content.organizationId,
    enableSubscriptions,
    isTierGated: data.content.isTierGated,
    includedInTierIds: data.content.includedInTierIds,
  }));

  // Access state — resolved reactively from the streaming promise.
  // A single ContentDetailView stays mounted; only these props change.
  //
  // `streamingExpiresAt` is the ISO 8601 expiry of the signed R2 URL from
  // loadAccessAndProgress (Codex-1ywzr). Threaded into VideoPlayer /
  // AudioPlayer so they can pre-emptively refresh before the signature
  // lapses, and reactively refresh via the 403 / MEDIA_ERR_NETWORK path
  // if the pre-emptive one doesn't fire (e.g. backgrounded tab).
  let accessState = $state({
    // Seeded from the server load: `hasAccess` may already be true for
    // publicly-accessible content (accessType === 'free') even when the
    // streaming promise is absent (unauthenticated visitor) or has yet to
    // resolve. The $effect below keeps this in sync with the streamed
    // result once it lands.
    // svelte-ignore state_referenced_locally
    hasAccess: data.hasAccess === true,
    streamingUrl: null as string | null,
    waveformUrl: null as string | null,
    readyVariants: null as string[] | null,
    streamingExpiresAt: null as string | null,
    revocationReason: null as AccessRevocationReason | null,
    // The /stream call failed without a verdict (Codex-h3ipg): the view
    // asks for a refresh instead of showing a paywall.
    accessCheckFailed: false,
    progress: null as {
      positionSeconds: number;
      durationSeconds: number;
      completed: boolean;
    } | null,
    // svelte-ignore state_referenced_locally
    loading: !!data.accessAndProgress,
  });

  /**
   * The membership is what opens this piece: a members' piece, the viewer's
   * plan covers it, and it is open to them (home-you U2: the calm line says
   * a failed payment only here, never on a free piece). A purchase opens it
   * on its own, so a piece bought outright is not the plan's: the template
   * asks the cards' access read (streamed) for that.
   */
  const opensWithMembership = $derived(
    accessState.hasAccess &&
      subscription.subCtx.requiresSubscription &&
      subscription.subCtx.hasSubscription &&
      subscription.subCtx.subscriptionCoversContent
  );

  // Shapes become what lands on them (Codex-4mxee.10.18 step 3b,
  // `arrive.ts`): read after the page, so its first visit carries none of it.
  // A held card has read it already; a part landing before it is in shows.
  let becoming = $state.raw<typeof import('$lib/components/ui/Skeleton/arrive')>();
  $effect(() => {
    void import('$lib/components/ui/Skeleton/arrive').then((helper) => (becoming = helper));
  });

  /**
   * A streamed part is in: its shapes (`which`) are stopped where their breath
   * had got to, the part is written, and what lands where they stood becomes
   * itself.
   */
  function landing(which: string, write: () => void) {
    const piece = document.querySelector(which)?.closest('.content-detail');
    const stood = becoming?.settle(piece, which) ?? [];
    write();
    if (stood.length > 0) void tick().then(() => becoming?.arrive(piece, stood));
  }

  // Track which promise we've already resolved to prevent re-triggering
  let resolvedPromise: Promise<unknown> | null = null;

  $effect(() => {
    const promise = data.accessAndProgress;
    // untrack writes to avoid reactive loop (reading promise, writing accessState)
    untrack(() => {
      if (promise && promise !== resolvedPromise) {
        accessState.loading = true;
        resolvedPromise = promise;
        promise.then((result) => {
          if (resolvedPromise === promise) landing('[data-wait="access"]', () => {
            accessState.hasAccess = result.hasAccess;
            accessState.streamingUrl = result.streamingUrl;
            accessState.waveformUrl = result.waveformUrl ?? null;
            accessState.readyVariants = result.readyVariants ?? null;
            accessState.streamingExpiresAt = result.expiresAt ?? null;
            accessState.revocationReason =
              (result as { revocationReason?: AccessRevocationReason | null })
                .revocationReason ?? null;
            accessState.accessCheckFailed = result.accessCheckFailed;
            accessState.progress = result.progress;
            accessState.loading = false;
          });
        });
      } else if (!promise) {
        // No streaming promise (unauthenticated visitor). Body access still
        // follows the server-computed policy — keep it honest by reading
        // data.hasAccess rather than forcing false.
        accessState.hasAccess = data.hasAccess === true;
        accessState.streamingUrl = null;
        accessState.waveformUrl = null;
        accessState.readyVariants = null;
        accessState.streamingExpiresAt = null;
        accessState.revocationReason = null;
        accessState.accessCheckFailed = false;
        accessState.progress = null;
        accessState.loading = false;
        resolvedPromise = null;
      }
    });
  });

  // Journey cross-link (Codex-2pryk.3.10) — resolved from the streamed
  // `parentCourses` promise. Mirrors the accessAndProgress pattern above: a
  // single ContentDetailView stays mounted, so we resolve into $state rather
  // than awaiting in markup (which would gate the whole view on the link).
  // The primary (first) published course drives the breadcrumb + "part of a
  // journey" context; buildJourneyUrl resolves same-origin root-relative (or
  // a cross-org absolute URL). Null → no journey chrome renders.
  let parentCourse = $state<{ title: string; salesHref: string } | null>(null);
  let resolvedParentCourses: Promise<unknown> | null = null;
  // Whether the piece is in a portal is not known until the read lands, and
  // it decides the crumb (H: the portal, else the topic), so the crumb waits
  // for it (round 3). True from the first render, the server's included.
  let parentCoursePending = $state(untrack(() => data.parentCourses != null));

  $effect(() => {
    const promise = data.parentCourses;
    untrack(() => {
      if (promise && promise !== resolvedParentCourses) {
        resolvedParentCourses = promise;
        parentCourse = null; // clear any stale link while the new one resolves
        parentCoursePending = true;
        promise.then((links) => {
          if (resolvedParentCourses !== promise) return;
          const course = links?.courses?.[0] ?? null;
          landing('[data-wait="course"]', () => {
            parentCourse = course
              ? { title: course.title, salesHref: buildJourneyUrl(page.url, course) }
              : null;
            parentCoursePending = false;
          });
        });
      } else if (!promise) {
        parentCourse = null;
        parentCoursePending = false;
        resolvedParentCourses = null;
      }
    });
  });

  // ── The piece look (Codex-4mxee.9.2; prototype H, kit/piece.js) ──
  // Who made it: the row's name at once; their face and line once streamed.
  let makerInfo = $state<PieceMakerInfo | null>(null);
  let resolvedMaker: Promise<unknown> | null = null;
  $effect(() => {
    const promise = data.maker;
    untrack(() => {
      if (promise === resolvedMaker) return;
      resolvedMaker = promise;
      makerInfo = null;
      void promise?.then((info) => {
        if (resolvedMaker === promise) makerInfo = info;
      });
    });
  });
  const bio = $derived(
    makerInfo?.bio ? { name: makerInfo.name, text: makerInfo.bio } : null
  );

  // Every portal it is in, with how far you are in yours (the sidebar's
  // read) and what the others take (the cards' access read: a visitor's is
  // nobody's; a signed-in read that failed says nothing, never a guess).
  // Null: the course read failed, and the block says so.
  const portalsRead = $derived(
    Promise.all([
      data.parentCourses,
      (data.yourPortals ?? Promise.resolve([])).catch(() => []),
      data.cardAccess,
    ])
      .then(([links, yours, access]) => {
        if (links === null) return null;
        const theirs = data.accessAndProgress ? (access.ok ? access.value : null) : NOBODY_ACCESS;
        return portalRows(links.courses, yours, theirs);
      })
      .catch(() => null)
  );
  // More from who made it, streamed: its shapes stand until it is read. They
  // are stopped as the read lands, before the `{#await}` sees it, so they are
  // still drawn (Codex-4mxee.10.18 step 3b).
  let moreShapes = $state<HTMLElement>();
  const moreRead = $derived(
    Promise.all([data.relatedContent, data.cardAccess]).then(([items, access]) => ({
      items,
      access,
      stood: becoming?.settle(moreShapes) ?? [],
    }))
  );
  // Free, or free for followers: the block upsells its portal (H).
  const freePiece = $derived(!content.priceCents && !content.isTierGated && !content.isTeamOnly);

  // What Save keeps: signed in only (a visitor has no Saved).
  const save = $derived(
    data.accessAndProgress ? savedOf(content, content.organization?.slug ?? data.org?.slug ?? null) : null
  );

  // Up next beside it while this piece plays (the stage leaves it to the aside).
  const upNextHere = $derived(
    player.piece?.id === content.id && player.started && player.queue.length > 0
  );

  // Back says where it goes (H: "Back to For you"): the place you came from;
  // a direct link goes to For you. Read from the move that draws this page,
  // so its first frame already says it (a card held open into this page
  // drew it so, Codex-4mxee.10.18); `afterNavigate` keeps it for later moves.
  let cameFrom = $state<string | null>(navigating.from?.url.pathname ?? null);
  afterNavigate(({ from, type }) => {
    if (type !== 'enter') cameFrom = from?.url.pathname ?? null;
  });
  const backLabel = $derived(backWord(cameFrom));
  function back() {
    if (cameFrom !== null && player.inApp) history.back();
    else void goto('/');
  }

  // Name only: the public list carries no email (it is anonymous).
  const creatorName = $derived(content.creator?.name ?? '');
  const titleSuffix = $derived(data.org?.name ?? 'Codex');
  const priceCents = $derived(content.priceCents ?? null);

  function displayPrice(cents: number | null): string {
    if (!cents) return m.content_price_free();
    return formatPrice(cents);
  }

  function handlePurchase() {
    purchasing = true;
    purchaseUnreachable = false;
    return async ({ result, update }: { result: any; update: () => Promise<void> }) => {
      purchasing = false;
      const outcome = purchaseOutcome(result);
      if (outcome === 'checkout') {
        window.location.href = result.data.sessionUrl;
        return;
      }
      // Offline: keep the page (update() would swap in the error page) and
      // say so where a checkout error goes (Codex-4mxee.10.9).
      if (outcome === 'unreachable') {
        purchaseUnreachable = true;
        return;
      }
      await update();
    };
  }
</script>

<!--
  Key by content ID to force full re-mount when navigating between content items.
  Without this, SvelteKit reuses the same component instance for different [contentSlug]
  params, and internal $state/$effect from the previous item can persist.
-->
{#key data.content.id}
<PieceTop label={backLabel} onback={back} />
<ContentDetailView
  content={content}
  contentBodyHtml={data.contentBodyHtml}
  hasAccess={accessState.hasAccess}
  accessLoading={accessState.loading}
  streamingUrl={accessState.streamingUrl}
  waveformUrl={accessState.waveformUrl}
  readyVariants={accessState.readyVariants}
  streamingExpiresAt={accessState.streamingExpiresAt}
  revocationReason={accessState.revocationReason}
  accessCheckFailed={accessState.accessCheckFailed}
  withdrawnHeld={data.withdrawnHeld ?? null}
  contentBodyUnavailable={data.contentBodyUnavailable ?? false}
  onaccessrestored={() => {
    // Clear the reason optimistically, then force a server-load re-run
    // so the next streaming URL request can succeed. `app:auth` is the
    // narrowest dep shared across content-detail loads.
    accessState.revocationReason = null;
    void invalidate('app:auth');
  }}
  progress={accessState.progress}
  isAuthenticated={!!data.accessAndProgress}
  formResult={purchaseUnreachable ? { checkoutError: m.offline_could_not_reach() } : form}
  {creatorName}
  {titleSuffix}
  journeyLink={parentCourse}
  journeyPending={parentCoursePending}
  requiresSubscription={subscription.subCtx.requiresSubscription}
  hasSubscription={subscription.subCtx.hasSubscription}
  subscriptionCoversContent={subscription.subCtx.subscriptionCoversContent}
  plans={{
    tiers: subscription.tiers,
    status: subscription.tiersStatus,
    currentPlan: subscription.subCtx.currentPlan,
    currentPeriodEnd: subscription.subCtx.currentPeriodEnd,
    pendingPlan: subscription.subCtx.pendingPlan,
  }}
  look="piece"
  {bio}
  {save}
  topic={data.topic ? { name: data.topic.name, href: `/topics/${encodeURIComponent(data.topic.slug)}` } : null}
>
  {#snippet maker()}
    <!-- A payment that did not go through, when the membership is what opens
         this piece (Codex-4mxee.10.7, home-you U2): the calm line under its
         title, in place of SubscribeButton's "Payment failed" and Stripe's
         page; it goes to Your membership. -->
    {#if opensWithMembership && content.organizationId}
      {@const orgId = content.organizationId}
      {#await data.cardAccess then access}
        {#if !(access.ok && access.value.bought.includes(content.id))}
          <PayLine {orgId} where="piece" />
        {/if}
      {/await}
    {/if}
    {#if creatorName}
      <PieceMaker
        name={creatorName}
        avatarUrl={makerInfo?.avatarUrl ?? null}
        href={makerInfo?.username ? buildCreatorsUrl(page.url, `/${makerInfo.username}`) : null}
        line={makerInfo ? (makerInfo.contentCount === 1 ? m.piece_maker_piece_one() : m.piece_maker_pieces({ count: String(makerInfo.contentCount) })) : null}
      />
    {/if}
  {/snippet}
  {#snippet portals()}
    <PiecePortals portals={portalsRead} free={freePiece} />
  {/snippet}
  {#snippet aside()}
    {#if upNextHere}
      <UpNextList headingId="piece-up-next" />
    {/if}
    {#await moreRead}
      <!-- The shelf as it will stand: its heading, and a row of card frames. -->
      <section class="piece-more" aria-hidden="true" bind:this={moreShapes}>
        <h2><Skeleton words={24} /></h2>
        <ul class="piece-more__row">
          {#each [1, 2, 3, 4] as order (order)}
            <li><Skeleton class="piece-more__card" height="auto" {order} /></li>
          {/each}
        </ul>
      </section>
    {:then { items, access, stood }}
      {@const more = moreFromMaker(items.map(pieceOf), { id: content.id, creatorId: content.creator?.id })}
      {#if more.length > 0}
        <section class="piece-more" aria-labelledby="piece-more-h" {@attach (node) => becoming?.arrive(node, stood)}>
          <h2 id="piece-more-h">{m.piece_more_from({ name: creatorName })}</h2>
          <ul class="piece-more__row" data-queue>
            {#each more as piece (piece.id)}
              <li>
                <PieceCard
                  {piece}
                  {access}
                  orgSlug={data.org?.slug ?? ''}
                  sizes={cappedSizes(50, '11rem')}
                  shape="1:1"
                />
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    {:catch}
      <!-- Never rejects (+page.server.ts); were it to, its shapes go. -->
    {/await}
  {/snippet}
  {#snippet purchaseForm()}
    {#if accessState.loading}
      <div class="access-skeleton">
        <Skeleton height="var(--space-6)" data-wait="access" />
        <Skeleton class="access-skeleton__button" height="var(--space-12)" order={1} data-wait="access" />
      </div>
    {:else}
      <form method="POST" action="?/purchase" use:enhance={handlePurchase}>
        <input type="hidden" name="contentId" value={content.id} />
        <button
          type="submit"
          class="content-detail__purchase-btn"
          disabled={purchasing}
        >
          {#if purchasing}
            {m.checkout_processing()}
          {:else}
            {m.checkout_purchase_button({ price: displayPrice(priceCents) })}
          {/if}
        </button>
      </form>
    {/if}
  {/snippet}
</ContentDetailView>

{/key}

<style>
  /* ── While access is read: the buy box's line and its button ── */
  .access-skeleton :global(.access-skeleton__button) {
    margin-top: var(--space-3);
    border-radius: var(--radius-md);
  }

  .access-skeleton {
    padding: var(--space-5);
    background: var(--color-surface);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
  }

  /* ── More from the maker, beside the piece (Codex-4mxee.9.2; prototype H,
     kit/piece.css .pc-more): one card size per row, two across, beside the
     piece or under it (H's side look keeps two at every width). ── */
  .piece-more h2 {
    margin: 0 0 var(--space-3);
    font-size: var(--text-lg);
  }

  .piece-more__row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* While it is read: each card at the shelf's shape (its 1:1 picture and the words under it). */
  .piece-more__row :global(.piece-more__card) {
    aspect-ratio: 2 / 3;
    border-radius: min(var(--radius-md), var(--space-4));
  }
</style>
