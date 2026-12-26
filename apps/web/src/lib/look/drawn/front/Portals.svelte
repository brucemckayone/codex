<!--
  @component Beside the river: what a portal is, one of them whole with its
  stages by name, and up to three more. Each opens the page that shows it.
  With none, nothing is said; not read, it is, and can be asked again.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { engravingOf } from '$lib/front/front-data';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import type { ShownPortal } from '../pages/front';
  import Engraving from '../parts/Engraving.svelte';
  import Failed from '../parts/Failed.svelte';

  interface Props {
    flag: ShownPortal | null;
    others: ShownPortal[];
    all: number | null;
    lost: boolean;
  }

  const { flag: first, others, all, lost }: Props = $props();
  const href = ({ portal }: ShownPortal) =>
    buildJourneyUrl(page.url, { slug: portal.slug, id: portal.id }, { surface: 'sales' });
  /** What the page it leads to shows too (`../move/which.ts`). */
  const travels = (what: 'drawing' | 'words', { row }: ShownPortal) =>
    row.courseId ? `${what}:portal/${row.courseId}` : undefined;
  const pictured = ({ row }: ShownPortal) => !!row.coverImageUrl;
  /** As many as the prototype's longest name, before it steps down a size. */
  const LONG = 30;
</script>

{#snippet picture(one: ShownPortal, sizes: string)}
  <Engraving engraving={engravingOf(one.row)} cover={one.row.coverImageUrl} {sizes} />
{/snippet}

{#each first ? [first] : [] as flag (flag.portal.id)}
  <section class="fp-jour" aria-labelledby="fp-jour">
    <header class="fp-ch"><h2 id="fp-jour">{m.drawn_front_longer_head()}</h2><p>{m.drawn_front_longer_say()}</p></header>
    <div class="fp-flag" data-blank={pictured(flag) ? undefined : ''}>
      <div class="fp-flag__w">
        <h3 data-long={flag.portal.title.length > LONG ? '' : undefined} data-travels={travels('words', flag)}>{flag.portal.title}</h3>
        {#if flag.portal.desc}<p>{flag.portal.desc}</p>{/if}
        {#if flag.portal.stageNames?.length}
          <ol class="fp-stages">{#each flag.portal.stageNames as name, i (i)}<li>{name}</li>{/each}</ol>
        {/if}
        {#if flag.say}<p class="fp-meta">{flag.say}</p>{/if}
        <div class="fp-acts"><a class="fp-btn3" href={href(flag)}>{m.card_cta_view_portal()}<span class="hid"> {flag.portal.title}</span></a></div>
      </div>
      {#if pictured(flag)}
        <a class="fp-print" href={href(flag)} tabindex="-1" aria-hidden="true" data-travels={travels('drawing', flag)}>{@render picture(flag, '(max-width: 56.25rem) 96vw, 52vw')}</a>
      {/if}
    </div>
    {#if others.length}
      <div class="fp-more">
        <ul class="fp-rail">
          {#each others as one (one.portal.id)}
            <li>
              <a href={href(one)}>
                {#if pictured(one)}<span class="fp-print" data-travels={travels('drawing', one)}>{@render picture(one, '(max-width: 43.75rem) 80vw, 27rem')}</span>{/if}
                <b data-travels={travels('words', one)}>{one.portal.title}</b>
                <span class="fp-rail__s">{one.row.kicker ? `${one.row.kicker}. ` : ''}{one.say}</span>
              </a>
            </li>
          {/each}
        </ul>
        {#if all}<p class="fp-more__all"><a class="fp-btn2" href="/explore#portals">{m.drawn_front_portals_all({ count: String(all) })}</a></p>{/if}
      </div>
    {/if}
  </section>
{:else}
  {#if lost}<section class="fp-jour"><Failed say={m.drawn_gates_failed()} /></section>{/if}
{/each}
