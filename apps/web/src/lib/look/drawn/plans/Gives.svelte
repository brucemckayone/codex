<!--
  @component What a plan gives: the portals that come with it, one to a line,
  each opening its own page; and what there is here to look round. The page
  does not read which pieces a plan has, so it does not say how many.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { PORTALS_PAGE_LIMIT } from '$lib/org-copy/sets';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import Engraving from '../parts/Engraving.svelte';
  import type { PlansRead } from './read';
  import { givesWords, portalsWith, portalWords, whatIsHere } from './words';

  interface Props {
    plan: { id: string; name: string };
    portals: PlansRead['portals'];
    stats: PlansRead['stats'];
  }

  const { plan, portals, stats }: Props = $props();
  const uid = $props.id();
  const BONES = [0, 1];
</script>

<section class="pn-gives dr-wrap" id="what" aria-labelledby="{uid}-h">
  <h2 id="{uid}-h">{m.drawn_plans_gives()}</h2>
  <Awaits value={portals}>
    {#snippet waiting()}
      <p class="pn-lead" aria-hidden="true"><Skeleton words={74} /></p>
      <ul class="pn-list" aria-hidden="true">
        {#each BONES as i (i)}
          <li>
            <div class="pn-row">
              <span class="pn-row__p"><Skeleton width="100%" height="100%" order={i} /></span>
              <h3><Skeleton words={14} order={i} /></h3>
              <div><p><Skeleton words={90} order={i} /></p></div>
            </div>
          </li>
        {/each}
      </ul>
    {/snippet}
    {#snippet children(all)}
      {@const come = portalsWith(all, plan.id)}
      <p class="pn-lead">{givesWords(plan.name, come.length, all.length >= PORTALS_PAGE_LIMIT)} {m.drawn_plans_gives_more()}</p>
      {#if come.length > 0}
        <ul class="pn-list">
          {#each come as portal (portal.pageId)}
            <li>
              <a class="pn-row" href={buildJourneyUrl(page.url, { slug: portal.slug, id: portal.pageId }, { surface: 'sales' })}>
                {#if portal.coverEngraving || portal.coverImageUrl}
                  <span class="pn-row__p" data-travels="drawing:portal/{portal.courseId}">
                    <Engraving engraving={portal.coverEngraving} cover={portal.coverImageUrl} sizes="(max-width: 43.75rem) 37vw, 21rem" />
                  </span>
                {/if}
                <h3 data-travels="words:portal/{portal.courseId}">{portal.title}</h3>
                <div>
                  {#if portal.tagline}<p>{portal.tagline}</p>{/if}
                  <p>{portalWords(portal)}</p>
                </div>
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    {/snippet}
  </Awaits>
  <Awaits value={stats}>
    {#snippet waiting()}<p class="pn-here" aria-hidden="true"><Skeleton words={60} /></p>{/snippet}
    {#snippet children(read)}
      <p class="pn-here">
        {whatIsHere(read) ?? ''}
        <a class="pn-link" href="/explore"><span class="ink-under">{m.drawn_plans_there_is_go()}</span></a>
      </p>
    {/snippet}
  </Awaits>
</section>
