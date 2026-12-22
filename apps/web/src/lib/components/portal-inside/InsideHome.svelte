<!--
  @component InsideHome

  The portal's home, inside it (prototype H `kit/portalspace.js` homeHtml):
  what it is and who guides it, how far you are, the one way in (Start here
  just bought, Continue or Welcome back partway, your next practice, or Walk
  it again with every stage walked), the whole path stage by stage, and your
  other portals here.
-->
<script lang="ts">
  import PayLine from '$lib/components/membership/PayLine.svelte';
  import {
    homeWay,
    type InsidePath,
    type InsideView,
    kindLen,
    mapCount,
    minutesLeft,
    numeralWidth,
    type Part,
    stageFull,
  } from '$lib/portals/inside/model';
  import type { InsideAbout } from '$lib/portals/inside/types';
  import { getThumbnailUrl } from '$lib/utils/image';
  import InsideIcon from './InsideIcon.svelte';
  import InsideProgress from './InsideProgress.svelte';

  interface Props {
    path: InsidePath;
    part: Part | null;
    /** Welcome back is said (H `backOf`). */
    back: boolean;
    title: string;
    lede: string | null;
    /** Who guides it, its cover, your other portals: null while on its way. */
    about: InsideAbout | null;
    orgId: string | null;
    hrefOf: (view: InsideView) => string;
    /** Another portal's inside. */
    portalHref: (slug: string) => string;
    onGo: (view: InsideView, event: MouseEvent) => void;
    /** Another portal opens in this one's place: Back still leaves to where you came from (H). */
    onPortal: (slug: string, event: MouseEvent) => void;
  }

  const { path, part, back, title, lede, about, orgId, hrefOf, portalHref, onGo, onPortal }: Props = $props();

  const way = $derived(homeWay(path, part, back));
  const target = $derived(path.list[way.to]);
  const x = $derived(part ? path.list[part.n] : path.next);
  const picture = $derived(x?.image ?? about?.cover ?? null);
  const left = $derived(part && target ? minutesLeft(target, part) : null);
  const others = $derived(about?.others ?? []);
  const shown = $derived(others.slice(0, 3));

  /** A stage opens at its next practice, else its first still to do, else its first (H). */
  const opensAt = (s: InsidePath['stages'][number]) =>
    (s.practices.find((p) => p.state === 'next') ?? s.practices.find((p) => p.state !== 'done') ?? s.practices[0]).n;
  const otherWord = (o: InsideAbout['others'][number]) =>
    o.status === 'completed' ? 'Walked' : o.done === 0 ? 'Not started' : `${o.done} of ${o.total}`;
</script>

<article class="ins-page ins-homepage">
  <header class="ins-head">
    <p class="ins-over">Your portal{about?.guide ? ` · Guided by ${about.guide}` : ''}</p>
    <h1 class="ins-title" id="insTitle" tabindex="-1">{title}</h1>
    {#if lede}<p class="ins-lede">{lede}</p>{/if}
    <p class="ins-prog"><InsideProgress {path} /></p>
    <i class="ins-bar" role="progressbar" aria-label="How far you are" aria-valuemin="0" aria-valuemax="100" aria-valuenow={path.percent}><b style:inline-size="{path.percent}%"></b></i>
    {#if about?.byMembership && orgId}<PayLine {orgId} where="piece" />{/if}
  </header>

  {#if target}
    <section class="ins-cont" aria-labelledby="insCont">
      <span class="ins-cont__pic" data-blank={picture ? undefined : ''}>
        {#if picture}<img src={getThumbnailUrl(picture, 'md')} alt="" loading="lazy" decoding="async" />{/if}
        {#if part}<i class="ins-cont__part" style:--p="{part.pct}%" aria-hidden="true"></i>{/if}
      </span>
      <div class="ins-cont__words">
        <p class="ins-over" id="insCont">{way.over}</p>
        <p class="ins-cont__title">{target.title}</p>
        <p class="ins-meta">{`${stageFull(path.stages[target.stage])} · ${kindLen(target)}${left ? ` · ${left}` : ''}`}</p>
      </div>
      <a
        class="ins-btn"
        data-v="primary"
        data-size="lg"
        href={hrefOf({ kind: 'practice', n: way.to })}
        data-ins="open:{way.to}"
        onclick={(e) => onGo({ kind: 'practice', n: way.to }, e)}
      >{way.cta}<InsideIcon name="right" /></a>
    </section>
  {/if}

  <section class="ins-map" aria-labelledby="insMap">
    <h2 class="ins-h2" id="insMap">The whole path, {path.stages.length} {path.stages.length === 1 ? 'stage' : 'stages'}</h2>
    <ol style:--ins-numw={numeralWidth(path.stages)}>
      {#each path.stages as s (s.i)}
        {@const at = opensAt(s)}
        <li class="ins-mapstg" data-s={s.state}>
          <a href={hrefOf({ kind: 'practice', n: at })} data-ins="open:{at}" onclick={(e) => onGo({ kind: 'practice', n: at }, e)}>
            <span class="ins-num" aria-hidden="true">{s.num}</span>
            <span class="ins-mapstg__words">
              <b>{#if s.named}{s.name}{:else}<span class="sr-only">Stage {s.num}</span>{/if}</b>
              {#if s.gloss}<span class="ins-mapstg__gloss">{s.gloss}</span>{/if}
              <span class="ins-mapstg__count">{mapCount(s)}</span>
            </span>
            <InsideIcon name="right" />
          </a>
        </li>
      {/each}
    </ol>
  </section>

  {#if others.length}
    <section class="ins-others" aria-labelledby="insOthers">
      <h2 class="ins-h2" id="insOthers">Your other portals</h2>
      <ul>
        {#each shown as o (o.slug)}
          <li><a class="ins-other" href={portalHref(o.slug)} data-ins="portal:{o.slug}" onclick={(e) => onPortal(o.slug, e)}><b>{o.title}</b><span>{otherWord(o)}</span></a></li>
        {/each}
      </ul>
      {#if others.length > shown.length}<p class="ins-meta">and {others.length - shown.length} more in <a class="ins-link" href="/library">Your library</a></p>{/if}
    </section>
  {/if}
</article>
