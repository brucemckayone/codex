<!--
  @component What a plan gives: the portals that come with it, one to a line,
  each opening its own page; and what there is here to look round. How many
  pieces it opens comes after the page and is never waited for: until then, and
  where it is not known, the same is said without a number. Portals that could
  not be read are not a plan without any: their place says so.

  What waits stands as tall as what most often lands, for the whole rest of the
  page is under it: three portals, with their words as long as most write them.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import Engraving from '../parts/Engraving.svelte';
  import Failed from '../parts/Failed.svelte';
  import type { PlanGives } from './holds';
  import type { PlansPortals, PlansRead } from './read';
  import { givesWords, portalsWith, portalWords, whatIsHere } from './words';

  interface Props {
    plan: { id: string; name: string };
    portals: PlansPortals;
    stats: PlansRead['stats'];
    /** What this plan opens, once that is in; null where it was not read. */
    given: Promise<PlanGives | null>;
  }

  const { plan, portals, stats, given }: Props = $props();
  const uid = $props.id();
  const BONES = [0, 1, 2];
</script>

<section class="pn-gives dr-wrap" id="what" aria-labelledby="{uid}-h">
  <h2 id="{uid}-h">{m.drawn_plans_gives()}</h2>
  <p class="pn-lead">
    <Awaits value={given} as="span">
      {#snippet waiting()}{givesWords(plan.name, '')}{/snippet}
      {#snippet children(gives)}{givesWords(plan.name, gives?.counted ?? '')}{/snippet}
    </Awaits>
    {m.drawn_plans_gives_more()}
  </p>
  <Awaits value={portals}>
    {#snippet waiting()}
      <ul class="pn-list" aria-hidden="true">
        {#each BONES as i (i)}
          <li>
            <div class="pn-row">
              <span class="pn-row__p"><Skeleton width="100%" height="100%" order={i} /></span>
              <h3><Skeleton words={14} order={i} /></h3>
              <div>
                <p><Skeleton words={90} order={i} /></p>
                <p><Skeleton words={36} order={i} /></p>
              </div>
            </div>
          </li>
        {/each}
      </ul>
    {/snippet}
    {#snippet children(all)}
      {@const come = portalsWith(all ?? [], plan.id)}
      {#if !all}
        <Failed say={m.drawn_gates_failed()} />
      {:else if come.length > 0}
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
  <p class="pn-here">
    <Awaits value={stats} as="span">
      {#snippet waiting()}<Skeleton words={130} />{/snippet}
      {#snippet children(read)}{whatIsHere(read) ?? ''}{/snippet}
    </Awaits>
    <a class="pn-link" href="/explore"><span class="ink-under">{m.drawn_plans_there_is_go()}</span></a>
  </p>
</section>
