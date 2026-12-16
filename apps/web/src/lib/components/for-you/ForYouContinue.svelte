<!--
  @component ForYouContinue

  Continue on For you (Org Home epic 5, Codex-4mxee.5.2; prototype H,
  kit/cont.js `mix` with compact cards, decided 2026-11-26 and 2026-11-28):
  ONE slider of one-size cards (a row of mixed sizes "looks sooooo bad"),
  everything this person is part-way through here, most recently played
  first, with the count in its heading and Your library beside it.

  Each card's "···" turns the card into its own menu: Details, Remove from
  Continue, Mark as finished. Both actions are optimistic in the browser's
  stores (`removeFromContinue`, `markFinished`) and roll back when the server
  refuses, so the card leaves at once and returns on a failure, with a toast.

  Each says what it did in a toast that offers Undo, in H's words (kit/app.js
  `data-ct-do`, Codex-4mxee.10.6): "Removed <title> from Continue. It is
  still in Your library." Undo puts back exactly what was there: the card, in
  its place (the served row's own time), at its position in the piece. A
  newer toast takes the last one's place, as H has one; a failed Undo says so.

  A tap on a card's body plays it where you are, small (H kit/app.js
  `ct-item`, Codex-4mxee.10.6): a film or recording resumes in the corner;
  an article opens. Its page is the menu's Details.

  Nothing started (nothing here, and no portal: a portal is its own way in):
  one Start here card. A FAILED read keeps its box and says so quietly; it is
  never "nothing to continue", and never Start here.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { ContentCard } from '$lib/components/ui/ContentCard';
  import { toast } from '$lib/components/ui/Toast';
  import Carousel from '$lib/components/carousel/Carousel.svelte';
  import {
    type ContinueUndo,
    markFinished,
    removeFromContinue,
  } from '$lib/collections';
  import {
    continueCount,
    continueShown,
    type LocalContinueRow,
    startHereShows,
  } from '$lib/for-you/yours';
  import type {
    ForYouContinue,
    ForYouPiece,
    ForYouRead,
  } from '$lib/for-you/types';
  import { getLibraryDisputeState } from '$lib/subscription/library-access';
  import { cappedSizes } from '$lib/utils/image';
  import { buildContentUrl } from '$lib/utils/subdomain';
  import { getDisplayThumbnail } from '$lib/utils/thumbnail';
  import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
  import * as m from '$paraglide/messages';
  import ForYouCardMenu from './ForYouCardMenu.svelte';
  import ForYouHead from './ForYouHead.svelte';

  interface Props {
    read: ForYouRead<ForYouContinue>;
    portals: ForYouRead<readonly unknown[]>;
    startPick: ForYouPiece | null;
    /** This device's progress rows (the browser's store, live). */
    localProgress: readonly LocalContinueRow[];
    orgSlug: string;
  }

  const { read, portals, startPick, localProgress, orgSlug }: Props = $props();

  const headId = $props.id();

  const shown = $derived(
    read.ok ? continueShown(read.value.items, localProgress) : []
  );
  const count = $derived(
    read.ok
      ? continueCount(read.value.total, read.value.items.length, shown.length)
      : 0
  );
  const startHere = $derived(
    !!startPick && startHereShows(read, portals, shown.length)
  );

  /** The card whose menu is open (one at a time). */
  let openId = $state<string | null>(null);

  const hrefOf = (item: ContinueWatchingItem) =>
    buildContentUrl(page.url, {
      slug: item.slug,
      id: item.id,
      organizationSlug: item.organizationSlug,
    });

  /** The Undo on screen: one at a time, as H's one toast. */
  let undoToastId: string | null = null;

  /**
   * Say what was done and offer its Undo at once (H shows it as the card
   * leaves). Undo waits for the action to land; a refused action takes its
   * toast away and says so instead.
   */
  async function offerUndo(
    pending: Promise<ContinueUndo | null>,
    words: { done: string; failed: string; undoFailed: string }
  ) {
    if (undoToastId) toast.dismiss(undoToastId);
    const shown = toast.add({
      variant: 'neutral',
      title: words.done,
      action: {
        label: m.for_you_undo(),
        onPress: () => {
          undoToastId = null;
          void pending.then(async (undo) => {
            if (undo && !(await undo())) toast.error(words.undoFailed);
          });
        },
      },
    });
    undoToastId = shown.id;
    if (!(await pending)) {
      toast.dismiss(shown.id);
      if (undoToastId === shown.id) undoToastId = null;
      toast.error(words.failed);
    }
  }

  function remove(item: ContinueWatchingItem) {
    void offerUndo(removeFromContinue(item.id), {
      done: m.for_you_removed_undo({ title: item.title }),
      failed: m.for_you_remove_failed(),
      undoFailed: m.for_you_undo_remove_failed({ title: item.title }),
    });
  }

  function finish(item: ContinueWatchingItem) {
    const length = item.progress.durationSeconds || item.duration;
    // The card as served: what an undo puts back on the server.
    const was = {
      positionSeconds: item.progress.positionSeconds,
      durationSeconds: item.progress.durationSeconds || item.duration,
      updatedAt: item.progress.updatedAt,
    };
    void offerUndo(markFinished(item.id, length, was), {
      done: m.for_you_finished_undo({ title: item.title }),
      failed: m.for_you_finish_failed(),
      undoFailed: m.for_you_undo_finish_failed({ title: item.title }),
    });
  }

  /** The card's three kinds; the list says articles 'written'. */
  const kindOf = (piece: ForYouPiece) =>
    piece.contentType === 'written' ? 'article' : piece.contentType;

  /**
   * One size for the row: a compact card, its picture beside its words. Its
   * width comes from the row's own width (below), as H's does.
   */
  const CARD = 'var(--fy-cont-w)';
</script>

{#if !read.ok}
  <section class="fy-part" data-part="continue" data-state="failed">
    <p class="fy-part__quiet" role="status">{m.for_you_continue_failed()}</p>
  </section>
{:else if shown.length > 0}
  <section class="fy-part" data-part="continue" aria-labelledby={headId}>
    <Carousel
      items={shown}
      itemMinWidth={CARD}
      itemMaxWidth={CARD}
      gap="var(--space-4)"
      showArrows={shown.length > 3}
      ariaLabel={m.for_you_continue_title()}
    >
      {#snippet head(arrows)}
        <ForYouHead
          id={headId}
          title={m.for_you_continue_title()}
          count={m.for_you_continue_count({ count: String(count) })}
          link={{ href: '/library', label: m.for_you_your_library() }}
          {arrows}
        />
      {/snippet}
      {#snippet renderItem(item)}
        {@const access = getLibraryDisputeState({
          accessType: item.accessType,
          organizationSlug: item.organizationSlug,
          purchaseDisputedAt: item.purchaseDisputedAt,
        })}
        <ContentCard
          variant="resume"
          shape="16:9"
          sizes={cappedSizes(82, '20rem')}
          chrome="transparent"
          id={item.id}
          title={item.title}
          thumbnail={item.thumbnail}
          contentType={item.contentType}
          duration={item.duration}
          href={hrefOf(item)}
          progress={item.progress}
          accessState={access.kind}
          bodyPlays
        >
          {#snippet overlay()}
            <ForYouCardMenu
              title={item.title}
              detailsHref={hrefOf(item)}
              open={openId === item.id}
              onOpenChange={(open) => (openId = open ? item.id : null)}
              onRemove={() => remove(item)}
              onFinish={() => finish(item)}
            />
          {/snippet}
        </ContentCard>
      {/snippet}
    </Carousel>
  </section>
{:else if startHere && startPick}
  <section class="fy-part" data-part="start" aria-labelledby={headId}>
    <ForYouHead id={headId} title={m.for_you_start_title()} />
    <p class="fy-part__line">{m.for_you_start_line()}</p>
    <div class="fy-start">
      <ContentCard
        variant="compact"
        shape="16:9"
        sizes={cappedSizes(92, '32rem')}
        id={startPick.id}
        title={startPick.title}
        thumbnail={getDisplayThumbnail(startPick)}
        description={startPick.description}
        contentType={kindOf(startPick)}
        duration={startPick.mediaItem?.durationSeconds ?? null}
        href={buildContentUrl(page.url, {
          slug: startPick.slug,
          id: startPick.id,
          organizationSlug: startPick.organization?.slug ?? orgSlug,
        })}
      />
    </div>
  </section>
{/if}

<style>
  .fy-part {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
    min-inline-size: 0;
    container-type: inline-size;
  }

  /* How many share the row (prototype H, kit/fy.css and cont.css): a card
     of 20rem on a tablet's row; from a desktop's, two across ("compact
     Continue needs more room": two on the narrowest desktop), three from a
     69rem window, four from 83rem. Read from the row's own width, H's
     windows through this frame's chrome: 64rem gives a 57rem row, 69rem a
     61.9rem one, 83rem a 65rem one. Min and max are the one share: one size
     per row. */
  .fy-part :global(.carousel) {
    --fy-cont-w: calc(var(--space-48) + var(--space-32));
  }

  @container (min-width: 40rem) {
    .fy-part :global(.carousel) {
      --fy-cont-w: calc((100% - var(--space-4)) / 2);
    }
  }

  @container (min-width: 61rem) {
    .fy-part :global(.carousel) {
      --fy-cont-w: calc((100% - 2 * var(--space-4)) / 3);
    }
  }

  @container (min-width: 65rem) {
    .fy-part :global(.carousel) {
      --fy-cont-w: calc((100% - 3 * var(--space-4)) / 4);
    }
  }

  /* A failed read keeps the box its skeleton held. */
  .fy-part[data-state='failed'] {
    min-block-size: var(--space-32);
    align-content: center;
  }

  .fy-part__quiet,
  .fy-part__line {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    text-wrap: pretty;
  }

  .fy-part__line {
    margin-block-start: calc(-1 * var(--space-2));
  }

  /* One card, as wide as a row card reads well. */
  .fy-start {
    max-inline-size: var(--container-sm);
  }
</style>
