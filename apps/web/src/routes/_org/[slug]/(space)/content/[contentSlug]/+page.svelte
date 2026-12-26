<!--
  @component ContentDetailPage (Org)

  Thin wrapper around ContentDetailView for the org content detail route.
  Handles page-specific concerns: hydration, purchase form with use:enhance,
  and org-specific data derivations.

  Uses SvelteKit streaming: content + contentBodyHtml are awaited (SEO + first paint),
  while relatedContent and accessAndProgress are streamed as bare promises.
-->
<script lang="ts">
  import { enhance } from '$app/forms';
  import { page } from '$app/state';
  import { purchaseOutcome } from '$lib/utils/could-not-reach';
  import { ownerName } from '$lib/utils/page-title';
  import * as m from '$paraglide/messages';
  import { ContentDetailView } from '$lib/components/content';
  import PieceCard from '$lib/components/kinds/PieceCard.svelte';
  import PieceMaker from '$lib/components/piece/PieceMaker.svelte';
  import PiecePortals from '$lib/components/piece/PiecePortals.svelte';
  import PieceTop from '$lib/components/piece/PieceTop.svelte';
  import PayLine from '$lib/components/membership/PayLine.svelte';
  import UpNextList from '$lib/components/player/UpNextList.svelte';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import { pieceOf } from '$lib/kinds/filters';
  import { createOpenedPiece } from '$lib/piece/opened.svelte';
  import { moreFromMaker } from '$lib/piece/piece-page';
  import { formatPrice } from '$lib/utils/format';
  import { cappedSizes } from '$lib/utils/image';
  import { buildCreatorsUrl } from '$lib/utils/subdomain';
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

  // What the load streams, as it arrives, and what is worked out from it.
  const opened = createOpenedPiece(() => data);

  const bio = $derived(
    opened.maker?.bio ? { name: opened.maker.name, text: opened.maker.bio } : null
  );
  // Free, or free for followers: the block upsells its portal (H).
  const freePiece = $derived(!content.priceCents && !content.isTierGated && !content.isTeamOnly);

  const titleSuffix = $derived(ownerName(data.org));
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
{#if data.drawn}
  <data.drawn.Page {data} {opened} />
{:else}
<PieceTop label={opened.backLabel} onback={opened.back} />
<ContentDetailView
  content={content}
  contentBodyHtml={data.contentBodyHtml}
  hasAccess={opened.access.hasAccess}
  accessLoading={opened.access.loading}
  streamingUrl={opened.access.streamingUrl}
  waveformUrl={opened.access.waveformUrl}
  readyVariants={opened.access.readyVariants}
  streamingExpiresAt={opened.access.expiresAt}
  revocationReason={opened.access.revocationReason}
  accessCheckFailed={opened.access.accessCheckFailed}
  withdrawnHeld={data.withdrawnHeld ?? null}
  contentBodyUnavailable={data.contentBodyUnavailable ?? false}
  onaccessrestored={opened.restored}
  progress={opened.access.progress}
  isAuthenticated={opened.signedIn}
  formResult={purchaseUnreachable ? { checkoutError: m.offline_could_not_reach() } : form}
  creatorName={opened.makerName}
  {titleSuffix}
  journeyLink={opened.portal}
  journeyPending={opened.portalPending}
  requiresSubscription={opened.subscription.requiresSubscription}
  hasSubscription={opened.subscription.hasSubscription}
  subscriptionCoversContent={opened.subscription.subscriptionCoversContent}
  plans={opened.plans}
  look="piece"
  {bio}
  save={opened.save}
  topic={data.topic ? { name: data.topic.name, href: `/topics/${encodeURIComponent(data.topic.slug)}` } : null}
>
  {#snippet maker()}
    <!-- A payment that did not go through, when the membership is what opens
         this piece (Codex-4mxee.10.7, home-you U2): the calm line under its
         title, in place of SubscribeButton's "Payment failed" and Stripe's
         page; it goes to Your membership. -->
    {#if opened.byMembership && content.organizationId}
      {@const orgId = content.organizationId}
      <Awaits value={data.cardAccess}>
        {#snippet children(access)}
          {#if !(access.ok && access.value.bought.includes(content.id))}
            <PayLine {orgId} where="piece" />
          {/if}
        {/snippet}
      </Awaits>
    {/if}
    {#if opened.makerName}
      <PieceMaker
        name={opened.makerName}
        avatarUrl={opened.maker?.avatarUrl ?? null}
        href={opened.maker?.username ? buildCreatorsUrl(page.url, `/${opened.maker.username}`) : null}
        line={opened.maker ? (opened.maker.contentCount === 1 ? m.piece_maker_piece_one() : m.piece_maker_pieces({ count: String(opened.maker.contentCount) })) : null}
      />
    {/if}
  {/snippet}
  {#snippet portals()}
    <PiecePortals portals={opened.portals} free={freePiece} />
  {/snippet}
  {#snippet aside()}
    {#if opened.upNext}
      <UpNextList headingId="piece-up-next" />
    {/if}
    <Awaits value={opened.more}>
      {#snippet waiting()}
        <!-- The shelf as it will stand: its heading, and a row of card frames. -->
        <section class="piece-more" aria-hidden="true">
          <h2><Skeleton words={24} /></h2>
          <ul class="piece-more__row">
            {#each [1, 2, 3, 4] as order}
              <li><Skeleton class="piece-more__card" height="auto" {order} /></li>
            {/each}
          </ul>
        </section>
      {/snippet}
      {#snippet children(shelf)}
      {@const more = moreFromMaker(shelf.items.map(pieceOf), { id: content.id, creatorId: content.creator?.id })}
      {#if more.length > 0}
        <section class="piece-more" aria-labelledby="piece-more-h">
          <h2 id="piece-more-h">{m.piece_more_from({ name: opened.makerName })}</h2>
          <ul class="piece-more__row" data-queue>
            {#each more as piece (piece.id)}
              <li>
                <PieceCard
                  {piece}
                  access={shelf.access}
                  orgSlug={data.org?.slug ?? ''}
                  sizes={cappedSizes(50, '11rem')}
                  shape="1:1"
                />
              </li>
            {/each}
          </ul>
        </section>
      {/if}
      {/snippet}
      <!-- Never rejects (+page.server.ts); were it to, its shapes go. -->
    </Awaits>
  {/snippet}
  {#snippet purchaseForm()}
    <Awaits value={opened.access.loading ? PENDING : true}>
      {#snippet waiting()}
        <div class="access-skeleton">
          <Skeleton height="var(--space-6)" />
          <Skeleton class="access-skeleton__button" height="var(--space-12)" order={1} />
        </div>
      {/snippet}
      {#snippet children()}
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
      {/snippet}
    </Awaits>
  {/snippet}
</ContentDetailView>
{/if}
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
