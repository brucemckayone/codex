<!--
  @component The portals a piece is part of: where it stands in each, and how
  far they are in theirs, or what another takes. Most pieces are in none, so
  nothing is drawn while it is read; one that failed says so, and never reads
  as "in none".
-->
<script lang="ts">
  import type { CoverEngraving } from '@codex/shared-types';
  import { page } from '$app/state';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
  import type { PiecePortal } from '$lib/piece/piece-page';
  import { insideHref } from '$lib/portals/inside/address';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import Engraving from '../parts/Engraving.svelte';
  import Failed from '../parts/Failed.svelte';
  import Rings from '../parts/Rings.svelte';
  import { howPortal } from '../say';

  interface Props {
    portals: Promise<PiecePortal[] | null>;
    /** This piece's name in a portal's address. */
    at: string;
    access: ForYouRead<ForYouAccess>;
    /** A portal's red engraving, where one has been made and is held here. */
    engravingOf: (courseId: string) => CoverEngraving | null;
  }

  const { portals, at, access, engravingOf }: Props = $props();
  const NONE: ReadonlySet<string> = new Set();
  /** What one that is not theirs takes. Nothing while that is not known. */
  function takes({ id, priceCents = null, includedInTierIds = [] }: PiecePortal): string {
    const { open, words } = howPortal({ pageId: id, courseId: id, priceCents, includedInTierIds }, access, NONE);
    return open ? m.drawn_piece_open_to_you() : words ? `${words}.` : '';
  }

  const far = ({ done, total }: { done: number; total: number }) =>
    done === 0
      ? m.drawn_piece_have_none()
      : done >= total
        ? m.drawn_piece_have_all()
        : m.drawn_piece_have_done({ done: String(done), total: String(total) });
</script>

<Awaits value={portals}>
  {#snippet children(rows)}
    {#if rows === null}
      <Failed say={m.drawn_piece_portals_failed()} />
    {:else}
      {#each rows as row (row.id)}
        <a class="pc-of" href={row.mine ? insideHref(row.slug, at) : buildJourneyUrl(page.url, row)}>
          {#if row.mine}
            <Rings stages={[{ name: '', total: row.mine.total, done: row.mine.done }]} width={72} names={false} travels="drawing:portal/{row.id}" />
          {:else if row.coverImageUrl}
            <span class="pc-of__p ink-edge"><Engraving engraving={engravingOf(row.id)} cover={row.coverImageUrl} sizes="6.4rem" /></span>
          {/if}
          <span>
            <small>{m.drawn_piece_part_of()}</small>
            <b data-travels="words:portal/{row.id}">{row.title}</b>
            {#if row.place}{m.drawn_piece_place({ n: String(row.place.position), total: String(row.place.total), stage: row.place.stageName })}{/if}
            {row.mine ? far(row.mine) : takes(row)}
          </span>
        </a>
      {/each}
    {/if}
  {/snippet}
</Awaits>
