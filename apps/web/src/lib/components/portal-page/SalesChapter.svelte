<!--
  @component SalesChapter

  One chapter of a portal's sales page, at a glance (Codex-4mxee.10.2;
  prototype H's decided `pform=glance`: `kit/portalglance.js` glanceChapter
  and glanceStage, over `kit/portalstory.js` and `kit/portalpage.js` chFilm,
  chPrice). Each is a layout its builder section already has: the problem's
  big statement, the transformation's steps, the curriculum's map, the
  benefits' checklist, the instructor's credentials and line, the
  testimonials' big quote, the faq's accordion after its numbers.

  The words are the creator's; the system decides how they sit: a heading at
  most `--text-3xl` (only the invite's is display-sized), longer words a step
  down (`data-len`), a long text or list behind Read more, a picture or clip
  framed beside the words and never under them, prices only from the offer.
  `data-word` names a text of the creator's where it stands by itself, for the
  portal maker (the names are the drawn pages' own).
-->
<script lang="ts">
  import { clock } from '$lib/utils/format';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { flushSync } from 'svelte';
  import HeroLoopVideo from '$lib/components/ui/HeroLoopVideo/HeroLoopVideo.svelte';
  import IntroVideoModal from '$lib/components/ui/IntroVideoModal/IntroVideoModal.svelte';
  import { COPY } from '$lib/page-builder/kit/model/copy';
  import { filmPlays } from '$lib/page-builder/kit/model/films';
  import type { FullFilm } from '$lib/page-builder/kit/page-context';
  import { FILM_COPY, filmPressLabel } from '$lib/page-builder/kit/primitives/film-copy';
  import { type FilmSource, filmRenewal, filmSource } from '$lib/page-builder/kit/primitives/film-source';
  import type { PreviewMedia, SalesFilm, SellPreview } from '$lib/page-builder/render/types';
  import { CAP, type Chapter, countWord, lenOf, type SalesStage } from '$lib/portals/sales/chapters';
  import { OFF_SALE } from '$lib/portals/sales/facts';
  import { getThumbnailSrcset, getThumbnailUrl } from '$lib/utils/image';
  import LongText from './LongText.svelte';
  import More from './More.svelte';

  interface Props {
    chapter: Chapter;
    /** The streamed films and the guide's portrait. */
    sellPreview: Promise<SellPreview | null>;
    requestFilm?: (film: SalesFilm) => Promise<FullFilm | null>;
    /** The checkout for one way in (`checkoutUrlForPath`). */
    checkout: (pathId: string | null) => string;
    /** Where "Open in the builder" goes for a section, for the page's manager only. */
    builder: ((sectionId: string | null) => string) | null;
    onnext: () => void;
  }

  const { chapter: c, sellPreview, requestFilm, checkout, builder, onnext }: Props = $props();

  const id = $props.id();
  let open = $state(false);

  // ── The first screen's film: the theatre, with sound (as the kit's Watch) ──
  // The intro film where there is one, else the hero's clip (H: the film plays
  // from the first screen). Its button says what a press plays: "Watch the
  // film" when it plays in full, else "Play the preview" (Codex-0hkkt).
  let film = $state.raw<PreviewMedia | null>(null);
  let source = $state.raw<FilmSource | null>(null);
  $effect(() => {
    if (c.kind !== 'film' || !c.film) return;
    let live = true;
    sellPreview.then(
      (preview) => {
        if (live) film = (c.kind === 'film' && c.film === 'intro' ? preview?.intro : preview?.heroClip) ?? null;
      },
      () => {}
    );
    return () => {
      live = false;
    };
  });
  const plays = $derived(film ? filmPlays(film, { still: false, requestFilm }) : null);
  const filmLabel = $derived(film ? filmPressLabel(plays) : FILM_COPY.preview);
  const filmLength = $derived.by(() => {
    const s = plays?.seconds;
    return s ? clock(Math.round(s)) : '';
  });
  function watch(): void {
    if (!film) return;
    // Only the intro film may play in full (`SalesFilm`); the hero's clip is its preview.
    source = filmSource(film, c.kind === 'film' && c.film === 'intro' ? 'intro' : undefined, requestFilm);
    flushSync();
  }

  const h2Len = (t: string) => lenOf(t, 52, 96);
</script>

{#snippet tick()}
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
{/snippet}
{#snippet arrow()}
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" /></svg>
{/snippet}
{#snippet lock()}
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></svg>
{/snippet}
{#snippet openInBuilder(sectionId: string | null, label: string)}
  {#if builder}
    <a class="pp-builder" href={builder(sectionId)} data-sveltekit-reload>Open in the builder: {label}</a>
  {/if}
{/snippet}
{#snippet head(eyebrow: string, heading: string | null, word?: string)}
  <p class="pp-over">{eyebrow}</p>
  {#if heading}<h2 class="ps-h" data-len={h2Len(heading)} data-word={word}>{heading}</h2>{/if}
{/snippet}

{#if c.kind === 'film'}
  <div class="pp-film" data-look={c.look} data-lettered={c.lettered ? '' : undefined}>
    {#if c.image}
      <div class="pp-film__pic">
        <img
          src={getThumbnailUrl(c.image, 'lg')}
          srcset={getThumbnailSrcset(c.image)}
          sizes={c.look === 'full' ? '100vw' : '(min-width: 56rem) 50vw, 100vw'}
          alt=""
          decoding="async"
          fetchpriority="high"
        />
      </div>
    {/if}
    <div class="pp-film__words">
      <p class="pp-over">{c.eyebrow}</p>
      <h1 class="pp-film__title" id="ppTitle" data-long={c.long ? '' : undefined}>{c.title}</h1>
      {#if c.lede}<LongText long={c.lede} cls="pp-film__lede" a={160} b={1000} word="line" />{/if}
      {#if c.meta}<p class="pp-meta">{c.meta}</p>{/if}
      <div class="pp-film__acts">
        {#if c.film}
          <button
            class="spp-btn"
            data-v="quiet"
            type="button"
            data-pp-film
            aria-disabled={film ? undefined : 'true'}
            onclick={watch}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m10 9 5 3-5 3z" /></svg>
            {filmLabel}{#if filmLength}&nbsp;<span class="pp-dim">{filmLength}</span>{/if}
          </button>
        {/if}
      </div>
      {@render openInBuilder(c.sectionId, 'The first screen')}
      <button class="pp-on" type="button" data-pp-next aria-label="Next: {c.next}" onclick={onnext}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9.5 6 6 6-6" /></svg>
        <span>See inside</span>
      </button>
    </div>
  </div>
  {#if source !== null && film}
    <IntroVideoModal
      open={true}
      src={source}
      renew={filmRenewal(film, 'intro', requestFilm)}
      poster={film.posterUrl}
      title={c.title}
      onclose={() => (source = null)}
    />
  {/if}
{:else if c.kind === 'ache'}
  {@const cap = c.longSigns ? CAP.signs - 1 : CAP.signs}
  {@const rest = c.signs.length - cap}
  <div class="ps pg" data-t="ache">
    <header class="pg-head">
      {@render head(c.eyebrow, c.heading, 'forYou')}
      {#if c.body}<LongText long={c.body} word="forYou" />{/if}
    </header>
    {#if c.signs.length}
      <ul class="ps-signs pg-signs" data-long={c.longSigns ? '' : undefined}>
        {#each c.signs as sign, i (i)}
          <li id={i >= cap ? `${id}-${i}` : undefined} hidden={i >= cap && !open}>{sign}</li>
        {/each}
      </ul>
      {#if rest > 0}
        <More label="See {countWord(rest)} more" alt="Show fewer" controls={c.signs.slice(cap).map((_, k) => `${id}-${cap + k}`).join(' ')} bind:open />
      {/if}
    {/if}
    {@render openInBuilder(c.sectionId, 'Big statement')}
  </div>
{:else if c.kind === 'turn'}
  {@const cap = c.longRows ? CAP.steps - 1 : CAP.steps}
  {@const rest = c.rows.length - cap}
  <div class="ps pg" data-t="turn">
    <header class="pg-head">
      {@render head(c.eyebrow, c.heading)}
      {#if c.body}<LongText long={c.body} />{/if}
    </header>
    {#if c.rows.length}
      <div class="pg-steps" data-long={c.longRows ? '' : undefined}>
        <p class="pg-steps__legend" aria-hidden="true"><span>{c.nowLabel}</span><span>{@render arrow()}</span><span>{c.afterLabel}</span></p>
        <ol class="pg-steps__rows">
          {#each c.rows as [now, after], i (i)}
            <li id={i >= cap ? `${id}-${i}` : undefined} hidden={i >= cap && !open}>
              {#if now}<span class="pg-steps__now"><span class="sr-only">{c.nowLabel}: </span>{now}</span>{:else}<span class="pg-steps__now" data-none></span>{/if}
              <span class="pg-steps__to" aria-hidden="true">{@render arrow()}</span>
              {#if after}<span class="pg-steps__after"><span class="sr-only">{c.afterLabel}: </span>{after}</span>{:else}<span class="pg-steps__after" data-none></span>{/if}
            </li>
          {/each}
        </ol>
        {#if rest > 0}
          <More label="See {countWord(rest)} more" alt="Show fewer" controls={c.rows.slice(cap).map((_, k) => `${id}-${cap + k}`).join(' ')} bind:open />
        {/if}
      </div>
    {/if}
    {@render openInBuilder(c.sectionId, 'Change by change')}
  </div>
{:else if c.kind === 'feel'}
  {@const more = c.items.some((item) => item.title && item.detail) || c.items.length > CAP.feel}
  <div class="ps pg" data-t="feel">
    <header class="pg-head">
      {@render head(c.eyebrow, c.heading)}
      {#if c.body}<LongText long={c.body} />{/if}
    </header>
    {#if c.items.length}
      <ul class="pg-check" data-n={Math.min(CAP.feel, c.items.length)} data-long={c.long ? '' : undefined}>
        {#each c.items as item, k (k)}
          <li id={k >= CAP.feel ? `${id}-i${k}` : undefined} hidden={k >= CAP.feel && !open}>
            {@render tick()}
            <span class="pg-check__words">
              <b>{item.title || item.detail}</b>
              {#if item.title && item.detail}<span class="pg-check__more" id="{id}-d{k}" hidden={!open}>{item.detail}</span>{/if}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
    {#if more}
      <More
        label="Read more"
        alt="Read less"
        controls={c.items.flatMap((item, k) => [k >= CAP.feel ? `${id}-i${k}` : null, item.title && item.detail ? `${id}-d${k}` : null]).filter(Boolean).join(' ')}
        bind:open
      />
    {/if}
    {@render openInBuilder(c.sectionId, 'Checklist')}
  </div>
{:else if c.kind === 'reel'}
  <div class="ps" data-t="reel">
    <div class="ps-reel__words">{@render head(c.eyebrow, c.heading)}</div>
    <figure class="ps-media ps-media--wide" data-kind="clip">
      <Awaits value={sellPreview}>
        {#snippet children(preview)}
        {@const clip = preview?.reel}
        {#if clip}
          <HeroLoopVideo src={clip.playlistUrl} posterUrl={clip.posterUrl ?? null} />
        {:else}
          <p class="pp-unread">The clip could not load just now.</p>
        {/if}
        {/snippet}
        {#snippet failed()}
        <p class="pp-unread">The clip could not load just now.</p>
        {/snippet}
      </Awaits>
    </figure>
    {#if c.caption}<p class="pp-meta ps-cap">{c.caption}</p>{/if}
    {@render openInBuilder(c.sectionId, 'Preview')}
  </div>
{:else if c.kind === 'guide'}
  {@const more = c.quote !== null && (c.story !== null || c.credentials.length > CAP.creds)}
  <div class="pp-guide ps-guide pg-guide">
    <Awaits value={sellPreview}>
      {#snippet waiting()}
      <span class="pp-guide__pic" data-mark aria-hidden="true">{c.initials}</span>
      {/snippet}
      {#snippet children(preview)}
      {#if preview?.guidePortraitUrl}
        <img class="pp-guide__pic" src={getThumbnailUrl(preview.guidePortraitUrl, 'md')} alt="" loading="lazy" />
      {:else}
        <span class="pp-guide__pic" data-mark aria-hidden="true">{c.initials}</span>
      {/if}
      {/snippet}
      {#snippet failed()}
      <span class="pp-guide__pic" data-mark aria-hidden="true">{c.initials}</span>
      {/snippet}
    </Awaits>
    <div class="pp-guide__words">
      <p class="pp-over">{c.eyebrow}</p>
      <h2 class="pp-guide__name" data-word="guide.name">{c.guide}</h2>
      {#if c.role}<p class="pg-role" data-word="guide.role">{c.role}</p>{/if}
      {#if c.credentials.length}
        <ul class="pg-creds">
          {#each c.credentials as credential, i (i)}
            <li id={more && i >= CAP.creds ? `${id}-c${i}` : undefined} hidden={more && i >= CAP.creds && !open}>{credential}</li>
          {/each}
        </ul>
      {/if}
      {#if c.quote}
        <blockquote class="pp-guide__bio" data-len={c.quoteLen}><p>“{c.quote}”</p></blockquote>
      {/if}
      {#if c.story}
        {#if more}
          <p class="ps-body" id="{id}-s" hidden={!open}>{c.story}</p>
        {:else}
          <LongText long={{ text: c.story, short: null }} />
        {/if}
      {/if}
      {#if more}
        <More
          label="Read more"
          alt="Read less"
          controls={[...c.credentials.slice(CAP.creds).map((_, k) => `${id}-c${CAP.creds + k}`), ...(c.story ? [`${id}-s`] : [])].join(' ')}
          bind:open
        />
      {/if}
      {@render openInBuilder(c.sectionId, 'Side by side')}
    </div>
  </div>
{:else if c.kind === 'proof'}
  {@const [first, ...rest] = c.quotes}
  <div class="pp-say ps-proof pg-proof">
    {@render head(c.eyebrow, c.heading)}
    {#if first}
      <figure class="pg-quote" data-len={first.len}>
        <span class="pp-quotes__mark" style="--i:0" aria-hidden="true"></span>
        <blockquote><LongText long={first.quote} cls="" wrap /></blockquote>
        {#if first.by}<figcaption class="pp-meta" data-word="voices.{first.at}.by">{first.by}</figcaption>{/if}
      </figure>
    {/if}
    {#if rest.length}
      <ul class="pg-quotes" id="{id}-r" hidden={!open}>
        {#each rest as q, k (k)}
          <li>
            <span class="pp-quotes__mark" style="--i:{k + 1}" aria-hidden="true"></span>
            <blockquote><LongText long={q.quote} cls="" wrap /></blockquote>
            {#if q.by}<p class="pp-meta" data-word="voices.{q.at}.by">{q.by}</p>{/if}
          </li>
        {/each}
      </ul>
      <More label="Read {countWord(rest.length)} more" alt="Show fewer" controls="{id}-r" bind:open />
    {/if}
    {@render openInBuilder(c.sectionId, 'Big quote')}
  </div>
{:else if c.kind === 'faq'}
  {@const rest = c.items.length - CAP.faq}
  <div class="ps pg" data-t="faq">
    <header class="pg-head">{@render head(c.eyebrow, c.heading)}</header>
    {#if c.facts.length}
      <ul class="pg-facts" data-n={c.facts.length}>
        {#each c.facts as [value, word] (word)}
          <li><b>{value}</b> <span>{word}</span></li>
        {/each}
      </ul>
    {/if}
    <div class="ps-faq pg-faq" data-n={c.items.length} data-fold>
      {#each c.items as q, i (i)}
        <details class="ps-q" id={i >= CAP.faq ? `${id}-${i}` : undefined} hidden={i >= CAP.faq && !open}>
          <summary><span data-word="faq.{q.at}.question">{q.question}</span></summary>
          <LongText long={q.answer} cls="" word="faq.{q.at}.answer" />
        </details>
      {/each}
    </div>
    {#if rest > 0}
      <More label="See {countWord(rest)} more questions" alt="Show fewer" controls={c.items.slice(CAP.faq).map((_, k) => `${id}-${CAP.faq + k}`).join(' ')} bind:open />
    {/if}
    {@render openInBuilder(c.sectionId, 'Expandable list')}
  </div>
{:else if c.kind === 'stage'}
  {#snippet words(s: SalesStage, withAbout: boolean)}
    <div class="ps-stage__words">
      <p class="ps-stage__num" aria-hidden="true">{s.num}</p>
      <h2 class="ps-h ps-stage__name" data-len={lenOf(s.name, 28, 56)} data-word="stages.{s.i}.name">{s.name}</h2>
      {#if s.gloss}<p class="ps-stage__line" data-word="stages.{s.i}.gloss">{s.gloss}</p>{/if}
      {#if withAbout && s.about}<LongText long={s.about} a={200} b={280} word="stages.{s.i}.about" />{/if}
      {#if s.practices.length}
        <details class="ps-detail">
          <summary><span>{s.quiet}</span></summary>
          <ol>
            {#each s.practices as p, k (k)}
              <li><span class="ps-detail__mark">{@render lock()}</span><span><b>{p.title}</b> {p.line}</span></li>
            {/each}
          </ol>
        </details>
      {:else}
        <p class="pp-meta ps-quiet">{s.quiet}</p>
      {/if}
    </div>
  {/snippet}
  {#snippet picture(src: string, band: boolean)}
    <figure class="ps-media" class:ps-media--band={band} data-kind="image">
      <img
        src={getThumbnailUrl(src, 'lg')}
        srcset={getThumbnailSrcset(src)}
        sizes={band ? '(min-width: 64rem) 60rem, 100vw' : '(min-width: 64rem) 34rem, (min-width: 48rem) 55vw, 100vw'}
        alt=""
        loading="lazy"
        decoding="async"
      />
    </figure>
  {/snippet}
  <div class="pp-stage ps-stage" data-fold={c.single ? 'one' : 'many'}>
    <i class="pp-route" aria-hidden="true"></i>
    <div class="pg-where">
      <p class="pp-over">{c.where}</p>
      <ol class="pg-stops" data-n={c.stops.length} data-many={c.many ? '' : undefined} aria-hidden="true">
        {#each c.stops as stop (stop.num)}
          <li data-on={stop.state === 'on' ? '' : undefined} data-past={stop.state === 'past' ? '' : undefined}>
            {#if !c.many}<span>{stop.num}</span>{/if}
          </li>
        {/each}
      </ol>
    </div>
    {#if c.single}
      {@const s = c.stages[0]}
      {#if s}
        <div class="pp-stage__one ps-stage__one" data-media={s.clip ? 'clip' : s.image ? 'image' : 'none'}>
          {@render words(s, true)}
          {#if s.clip}
            <!-- Its clip (H P4): muted and looped, played by the page only while this chapter is here; its still the poster, and under reduced motion all it shows. -->
            <figure class="ps-media" data-kind="clip">
              <HeroLoopVideo
                src={s.clip}
                posterUrl={s.image ? getThumbnailUrl(s.image, 'lg') : null}
                posterSrcset={s.image ? getThumbnailSrcset(s.image) : ''}
                posterSizes="(min-width: 64rem) 34rem, (min-width: 48rem) 55vw, 100vw"
              />
            </figure>
          {:else if s.image}{@render picture(s.image, false)}{/if}
        </div>
      {/if}
    {:else}
      {#if c.band}{@render picture(c.band, true)}{/if}
      {#each c.stages as s (s.i)}
        <div class="pp-stage__one ps-stage__one" data-media="none">{@render words(s, false)}</div>
      {/each}
    {/if}
  </div>
{:else if c.kind === 'price'}
  <div class="pp-price">
    <div class="pp-price__get">
      <p class="pp-over">{c.eyebrow}</p>
      <h2 class="ps-invite__h" data-len={c.headingLen}>{c.heading}</h2>
      {#if c.body}<LongText long={c.body} />{/if}
      <ul class="pp-ticks">
        {#each c.gets as get (get)}
          <li>{@render tick()}<span>{get}</span></li>
        {/each}
      </ul>
      {@render openInBuilder(c.sectionId, 'Pricing')}
    </div>
    {#if c.paused}
      <div class="pp-ways" data-n="1">
        <article class="pp-way pp-notice" role="status">
          <p class="pp-over pp-notice__heading">{c.paused.title}</p>
          <p class="pp-unread pp-notice__body">{c.paused.body}</p>
        </article>
      </div>
    {:else if c.ways === null}
      <div class="pp-ways" data-n="1">
        <article class="pp-way">
          <p class="pp-unread">The price could not be read just now. Try again in a moment.</p>
          <a class="spp-btn" data-v="quiet" data-size="lg" href={checkout(null)}>Go to the checkout</a>
        </article>
      </div>
    {:else}
      <div class="pp-ways" data-n={Math.max(1, c.ways.length)}>
        {#each c.ways as way (way.pathId)}
          <article class="pp-way" data-way={way.kind}>
            <p class="pp-over">{way.over}</p>
            <p class="pp-way__price">{way.price}<span>{way.per}</span></p>
            <ul class="pp-ticks">
              {#each way.ticks as t (t)}
                <li>{@render tick()}<span>{t}</span></li>
              {/each}
            </ul>
            <a
              class="spp-btn"
              data-v={way.kind === 'purchase' && c.ways.length > 1 ? 'quiet' : 'primary'}
              data-size="lg"
              href={checkout(way.pathId)}
              data-pp-way={way.pathId}>{way.button}</a
            >
          </article>
        {:else}
          <!-- Nothing is open: no way in, and no link to a checkout that would say so (H draws "Free" here; the app has no free portal). -->
          <article class="pp-way" data-way="closed">
            {#if c.offSale}
              <p class="pp-over">{OFF_SALE}</p>
            {:else}
              <p class="pp-over">{COPY.cta.unavailableTitle}</p>
              <p class="pp-unread">{COPY.cta.unavailableBody}</p>
            {/if}
          </article>
        {/each}
      </div>
    {/if}
  </div>
{/if}
