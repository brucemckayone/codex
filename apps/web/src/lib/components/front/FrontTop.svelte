<!--
  @component FrontTop

  The Front's first screen (H `top`): the org's words over (or beside) its
  world, its picture or its film, the one ask, the line under it that says
  what joining gives, the lead's own thing, and the org in numbers. Its
  plan is `topPlan`'s, the same one the head reads.

  Every word here is in the first HTML and the same for everyone; only the
  ask's words and the line under it change once we know who is looking, in
  boxes already the size of both.
-->
<script lang="ts">
  import { ChevronDownIcon, PlayIcon } from '$lib/components/ui/Icon';
  import type { FrontPiece, FrontPortal, FrontTopic } from '$lib/front/front-model';
  import { lengthOf, lenStep, KIND_WORD, n, gbp } from '$lib/front/front-model';
  import type { PosterUrls } from '$lib/front/front-poster';
  import type { FrontView } from '$lib/front/front-view';
  import FrontAsk from './FrontAsk.svelte';
  import FrontImg from './FrontImg.svelte';
  import FrontPoster from './FrontPoster.svelte';
  import FrontWorld from './FrontWorld.svelte';

  interface Props {
    view: FrontView;
    name: string;
    poster: PosterUrls | null;
    me: 'new' | 'signed';
    busy: boolean;
    onfollow: () => void;
    onfilm: (from: HTMLElement) => void;
    onpreview: (piece: FrontPiece, from: HTMLElement) => void;
    pieceHref: (piece: FrontPiece) => string;
    portalHref: (portal: FrontPortal) => string;
    topicHref: (topic: FrontTopic) => string;
  }

  const {
    view,
    name,
    poster,
    me,
    busy,
    onfollow,
    onfilm,
    onpreview,
    pieceHref,
    portalHref,
    topicHref,
  }: Props = $props();

  const top = $derived(view.top);
  const plan = $derived(top.plan);
  const media = $derived(plan.media);
  const framed = $derived(media.kind === 'picture' || media.kind === 'film');

  let root: HTMLElement | undefined = $state();
  /** The words the world keeps its light from: the bar's, and this screen's own. */
  function words(): Element[] {
    const scope = root?.closest('.fr');
    if (!root || !scope) return [];
    return [
      scope.querySelector('.fr-bar__in'),
      ...root.querySelectorAll('.fr-top__words, .fr-top__foot'),
    ].filter((el): el is Element => el !== null);
  }

  /** The lead's piece plays its preview here; a modified press still opens its page. */
  function playFeature(event: MouseEvent, piece: FrontPiece) {
    if (!piece.preview || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onpreview(piece, event.currentTarget as HTMLElement);
  }
</script>

<section
  bind:this={root}
  class="fr-top"
  data-block="top"
  data-top={plan.layout}
  data-media={media.kind}
  data-full={String(plan.full)}
  data-dark={String(plan.dark)}
  aria-labelledby="frH1"
>
  {#if plan.full && media.kind === 'world'}
    <div class="fr-ground" data-media="world">
      <FrontPoster {poster} first />
      <FrontWorld at="top" {words} />
    </div>
  {:else if plan.full && media.pic}
    <div class="fr-ground" data-media={media.kind}>
      <FrontImg class="fr-ground__img" image={media.pic} alt={media.pic.alt} sizes="100vw" eager />
      <div class="fr-veil" aria-hidden="true"></div>
    </div>
  {:else if view.look === 'world'}
    <!-- World keeps its dark ground under a framed picture: its poster, still. -->
    <div class="fr-ground" data-media="still"><FrontPoster {poster} first /></div>
  {/if}

  <div class="fr-top__in fr-wrap">
    <div class="fr-top__words">
      {#if top.by}
        <p class="fr-by">
          {#if top.by.image}
            <FrontImg class="fr-by__img" image={top.by.image} alt="" sizes="2.75rem" eager />
          {:else}
            <span class="fr-by__img fr-blank" aria-hidden="true">{top.by.first.charAt(0)}</span>
          {/if}
          <span>{top.by.first}{top.by.craft ? `, ${top.by.craft.toLowerCase()}` : ''}</span>
        </p>
      {:else if top.kinds}
        <p class="fr-label">{top.kinds}</p>
      {/if}
      <h1 class="fr-display" id="frH1" data-len={lenStep(top.headline)}>{top.headline}</h1>
      {#if top.line}
        <p class="fr-top__line" data-len={lenStep(top.line, 'line')}>{top.line}</p>
      {/if}
      <div class="fr-actions">
        <FrontAsk words={view.ask} v={plan.dark ? 'on-media' : 'primary'} {me} {busy} {onfollow} />
        {#if top.film}
          <button
            type="button"
            class="fr-btn fr-second"
            data-v={plan.dark ? 'on-media-quiet' : 'quiet'}
            data-size="lg"
            data-fr-film
            onclick={(e) => onfilm(e.currentTarget)}
          ><PlayIcon fill="currentColor" />Watch our film, {top.film.length}</button>
        {/if}
      </div>
      <p class="fr-meta fr-swap">
        <span data-for="new">{top.metaNew}</span><span data-for="signed">{top.metaSigned}</span>
      </p>

      {#if top.feature?.kind === 'work'}
        {@const p = top.feature.piece}
        <a class="fr-feat" href={pieceHref(p)} data-piece={p.id} onclick={(e) => playFeature(e, p)}>
          {#if p.image}
            <FrontImg class="fr-feat__img" image={p.image} alt="" sizes="5.5rem" />
          {:else}
            <span class="fr-feat__img fr-blank"><PlayIcon fill="currentColor" /></span>
          {/if}
          <span class="fr-feat__w">
            <span class="fr-label">{KIND_WORD[p.kind]}{lengthOf(p) ? `, ${lengthOf(p)}` : ''}. Free once you join</span>
            <b class="fr-feat__t">{p.title}</b>
            <span class="fr-feat__go"><PlayIcon fill="currentColor" />{p.preview ? 'Play a 30-second preview' : 'Have a look'}</span>
          </span>
        </a>
      {:else if top.feature?.kind === 'portal'}
        {@const p = top.feature.portal}
        <a class="fr-feat" data-kind="portal" href={portalHref(p)} data-piece={p.id}>
          {#if p.image}
            <FrontImg class="fr-feat__img" image={p.image} alt="" sizes="8rem" />
          {:else}
            <span class="fr-feat__img fr-blank">{p.title.charAt(0)}</span>
          {/if}
          <span class="fr-feat__w">
            <span class="fr-label">A guided portal, {n(p.stages, 'stage')} and {n(p.practices, 'practice')}</span>
            <b class="fr-feat__t">{p.title}</b>
            <span class="fr-feat__go">Look inside{p.priceCents != null ? `, ${gbp(p.priceCents)}` : ''}<PlayIcon fill="currentColor" /></span>
          </span>
        </a>
      {:else if top.feature?.kind === 'subjects'}
        <ul class="fr-feat-doors">
          {#each top.feature.topics as t (t.id)}
            <li>
              <a class="fr-mini-door" href={topicHref(t)}>
                {#if t.image}<FrontImg image={t.image} alt="" sizes="11rem" />{/if}
                <b>{t.name}</b>
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    {#if !plan.full && framed && media.pic}
      <figure class="fr-plate" data-media={media.kind}>
        <div class="fr-plate__box">
          <FrontImg
            class="fr-plate__img"
            image={media.pic}
            alt={media.pic.alt}
            sizes="(min-width: 64rem) 40vw, 92vw"
            eager
          />
        </div>
        {#if media.cap}<figcaption class="fr-cap">{media.cap}</figcaption>{/if}
      </figure>
    {/if}
  </div>

  <div class="fr-top__foot fr-wrap">
    {#if top.facts.length}
      <ul class="fr-facts" aria-label="{name} in numbers">
        {#each top.facts as f (f.words)}
          <li data-f={f.hours ? 'hours' : undefined}><b>{f.n}</b> {f.words}</li>
        {/each}
      </ul>
    {/if}
    <a class="fr-cue" href="#inside">See what is inside<ChevronDownIcon /></a>
  </div>
</section>
