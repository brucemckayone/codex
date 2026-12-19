<!--
  @component FrontInside

  "What is inside" (H `inside`): the depth. The org's subjects as doorways
  or an index, each to Explore on that subject; with fewer than two
  subjects, what it makes, counted, each to Explore on that kind. It holds
  the `#inside` anchor the first screen's cue points to.

  The subjects STREAM (Shell + Stream): the block keeps its box, shimmering,
  until they land. A failed read draws the counts, which the page already
  has, so the box never empties.
-->
<script lang="ts">
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import type { FrontCounts, FrontSettings, FrontTopic } from '$lib/front/front-model';
  import { n } from '$lib/front/front-model';
  import { insideOf } from '$lib/front/front-view';
  import type { Lead } from '@codex/validation';
  import FrontImg from './FrontImg.svelte';

  interface Props {
    topics: Promise<FrontTopic[] | null>;
    counts: FrontCounts;
    settings: FrontSettings;
    lead: Lead;
    topicHref: (topic: FrontTopic) => string;
  }

  const { topics, counts, settings, lead, topicHref }: Props = $props();

  const KIND_HREF = {
    video: '/explore?type=video',
    audio: '/explore?type=audio',
    written: '/explore?type=written',
    portal: '/portals',
  } as const;
</script>

<Awaits value={topics}>
  {#snippet waiting()}
  <section class="fr-sec" data-block="inside" data-l="wait" id="inside" aria-labelledby="frInside" aria-busy="true">
    <div class="fr-wrap">
      <header class="fr-head"><h2 class="fr-h2" id="frInside">What is inside</h2></header>
      <div class="fr-wait" aria-hidden="true"><Skeleton height="auto" /><Skeleton height="auto" order={1} /><Skeleton height="auto" order={2} /></div>
    </div>
  </section>
  {/snippet}
  {#snippet children(list)}
  {@const v = insideOf(list, counts, settings, lead)}
  <section class="fr-sec" data-block="inside" data-l={v.layout} id="inside" aria-labelledby="frInside">
    <div class="fr-wrap">
      <header class="fr-head">
        <h2 class="fr-h2" id="frInside">What is inside</h2>
        <p class="fr-sub">{v.sub}</p>
      </header>
      {#if v.layout === 'kinds'}
        {#if v.kinds.length}
          <ul class="fr-kinds">
            {#each v.kinds as k (k.type)}
              <li><a href={KIND_HREF[k.type]}><b>{k.count}</b><span>{k.words}</span></a></li>
            {/each}
          </ul>
        {/if}
      {:else if v.layout === 'index'}
        <ul class="fr-index">
          {#each v.topics as t (t.id)}
            <li>
              <a class="fr-index__a" href={topicHref(t)}>
                <b class="fr-index__t">{t.name}</b>
                {#if t.blurb}<span class="fr-index__b">{t.blurb}</span>{/if}
                <span class="fr-index__n">{n(t.count || 1, 'piece')}</span>
              </a>
            </li>
          {/each}
        </ul>
      {:else}
        <ul class="fr-doors" data-n={v.topics.length}>
          {#each v.topics as t (t.id)}
            <li>
              <a class="fr-door" href={topicHref(t)} data-blank={t.image ? undefined : ''}>
                {#if t.image}
                  <FrontImg class="fr-door__img" image={t.image} alt="" sizes="(min-width: 48rem) 30vw, 46vw" />
                {:else}
                  <span class="fr-door__img fr-blank" aria-hidden="true">{t.name.charAt(0)}</span>
                {/if}
                <span class="fr-door__w">
                  <b class="fr-door__t" data-len={t.name.length > 34 ? 'l' : t.name.length > 20 ? 'm' : 's'}>{t.name}</b>
                  <span class="fr-door__n">{n(t.count || 1, 'piece')}</span>
                </span>
              </a>
            </li>
          {/each}
        </ul>
        {#if v.more}
          <p class="fr-more"><a class="fr-link" href="/explore">All {v.more} subjects</a></p>
        {/if}
      {/if}
    </div>
  </section>
  {/snippet}
</Awaits>
