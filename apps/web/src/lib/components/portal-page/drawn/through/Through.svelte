<!--
  @component Through: "Through", a portal's sales page

  Scrolling is walking. A line of doorways cut by hand, each leading to a
  stage's room, darker as you go down and warmer at the last; and then you
  come out into the light, where the plain facts are. The words are set on the
  wall beside the doorway, as in a gallery. It is what draws a portal nobody
  has chosen a page for.

  The words are here, whole, from the server: with no script the page reads
  from the title to the price, one room under another, and the way in is a
  form. `through.ts` then walks (`[data-walk]`): a wall is held while the way
  to the next room (`.walk`) goes by under it. With less motion asked for, one
  room gives way to the next at once. A portal with no stages yet has its one
  doorway, and past it the light: it is what somebody sees who begins to make
  one.
-->
<script lang="ts">
  import { coverLights } from '$lib/components/ui/PortalWorld/world-colours';
  import {
    action,
    afterPaying,
    cap,
    holds,
    kindOf,
    lasts,
    pace,
    plural,
    standing,
    STRIPE,
    sum,
    unsure,
    word,
  } from '$lib/portals/sales/facts';
  import type { DocPractice } from '$lib/portals/sales/document';
  import { getThumbnailSrcset } from '$lib/utils/image';
  import { hex } from '../colour';
  import Cover from '../Cover.svelte';
  import { keepDrawn } from '../keep-drawn.svelte';
  import Leads from '../Leads.svelte';
  import { priceWidth, widestWord } from '../letters';
  import { type DrawnPageProps, OFFER_PARAM } from '../props';
  import { wayIn } from '../way-in.svelte';
  import { roomsOf } from './colours';
  import { startThrough } from './through';
  import { nameSize, quoteSize, titleSize } from './words';

  const { doc, brand, signedIn, links, guideImage, film, world }: DrawnPageProps = $props();

  /** A stage with more practices than this, and one, folds the rest away. */
  const SHOWN = 5;
  /** More stages than this have a number in the bar, not a mark each. */
  const MARKS = 7;
  /** With more stages than this the way between two is shorter. */
  const LONG = 6;

  const track = $derived(brand.head.track);
  const n = $derived(doc.stages.length);
  /** The floor that holds every doorway upside down is this page at its best. */
  const weather = $derived(world ?? 'water');
  const first = $derived(roomsOf(brand, doc.stages, null, weather === 'night'));
  const act = $derived(action(doc));
  const stands = $derived(standing(doc));
  const total = $derived(sum(doc));
  const doubt = $derived(unsure(doc));
  const ways = $derived(doc.offer.state === 'open' ? doc.offer.ways : null);

  const choice = wayIn(() => ways);
  const way = $derived(choice.way);

  /** The part of the page that is being read. */
  let here = $state('start');
  const at = $derived(doc.stages.findIndex((_, i) => here === `stage-${i + 1}`));
  /** Past the last door. */
  const out = $derived(at < 0 && here !== 'start');

  let root: HTMLElement | undefined = $state();
  keepDrawn({
    root: () => root,
    start(on) {
      return startThrough(on, {
        world: weather,
        rooms: (lights) => roomsOf(brand, doc.stages, lights, weather === 'night'),
        cover: () => doc.cover?.src ?? null,
        lights: coverLights,
        pictures: () => doc.stages.map((stage) => stage.image),
        at: (part) => {
          here = part;
        },
      });
    },
    news: () => [doc, guideImage, way],
  });
</script>

{#snippet practice(one: DocPractice)}
  <li>
    <h3>{one.title}</h3>
    <p class="kind num">{kindOf(one)}</p>
  </li>
{/snippet}

<div
  bind:this={root}
  class={['dp-through', n > LONG && 'lots']}
  data-here={here || 'start'}
  style:--ink={brand.paper}
  style:--wall={hex(first.wall[0])}
  style:--day-ink={brand.ink}
  style:--day-words={brand.words}
  style:--paper={brand.paper}
  style:--primary={brand.primary}
  style:--on-primary={brand.onPrimary}
  style:--radius={brand.radius}
  style:--font-head={brand.head.family}
  style:--font-body={brand.body}
  style:--head-weight={brand.head.weight}
  style:--track="{track}em"
>
  <!-- As tall as the screen while a phone's own bars are in the way. -->
  <div class="probe" aria-hidden="true"></div>
  <!-- The stages' pictures, each in the doorway beside its own words (`through.ts`). -->
  <div class="views" aria-hidden="true"></div>

  <nav class="top" aria-label={doc.org}>
    <a href={links.home}>{doc.org}</a>
    {#if signedIn}<a href={links.you}>You</a>{:else}<a href={links.signIn}>Sign in</a>{/if}
  </nav>

  <section
    id="start"
    class="room first"
    style:--own-wall={hex(first.wall[0])}
    data-part="start"
    aria-labelledby="title"
    tabindex="-1"
  >
    <div class="wall">
      <div class="text">
        <div class="open">
          <h1
            id="title"
            class={titleSize(doc.title)}
            style:--em={widestWord(doc.title, track).toFixed(2)}
          >
            {doc.title}
          </h1>
          {#if doc.line}<p class="line" data-word="line">{doc.line}</p>{/if}
          {#if total || doc.guide}
            <p class="facts num">
              {#if total}<span>{total}</span>{/if}
              {#if doc.guide}<span>Led by {doc.guide.name}</span>{/if}
            </p>
          {/if}
          <p class="do">
            {#if act}
              <a class="go" href="#price">{act.label}</a>
              {#if act.second}<span class="num">{act.second}</span>{/if}
            {:else if stands}{stands.head}{/if}
          </p>
          {#if n || doc.film}
            <p class="look">
              {#if n}<a class="walk-in" href="#stage-1">Walk in</a>{/if}
              {#if doc.film}
                <button class="play" type="button" data-wait={film ? undefined : ''} onclick={film?.play}>
                  <i aria-hidden="true"></i><span>{film?.label ?? 'Watch the film'}</span>
                </button>
              {/if}
            </p>
          {/if}
        </div>
        {#if doc.forYou || doc.after.length || doc.needs}
          <div class="why">
            {#if doc.forYou}
              <p class="for" data-word="forYou">{doc.forYou.say}</p>
              {#if doc.forYou.more}<p class="more-of" data-word="forYou">{doc.forYou.more}</p>{/if}
            {/if}
            {#if doc.after.length}
              <div class="after">
                <h2>Afterwards</h2>
                <ul>
                  {#each doc.after as { text, at }, i (i)}<li data-word="after.{at}">{text}</li>{/each}
                </ul>
              </div>
            {/if}
            {#if doc.needs}
              <div class="needs">
                <h2>What you need</h2>
                <p data-word="needs">{doc.needs}</p>
              </div>
            {/if}
          </div>
        {/if}
      </div>
    </div>
    <div class="walk" aria-hidden="true"></div>
  </section>

  {#each doc.stages as stage, i (i)}
    {@const shown = stage.practices.length > SHOWN + 1 ? SHOWN : stage.practices.length}
    {@const rest = stage.practices.slice(shown)}
    <section
      id="stage-{i + 1}"
      class="room stage"
      style:--own-wall={hex(first.wall[i + 1])}
      data-part="stage-{i + 1}"
      aria-labelledby="n{i + 1}"
      tabindex="-1"
    >
      <div class="wall">
        <div class="text">
          <h2
            id="n{i + 1}"
            class={nameSize(stage.name)}
            style:--em={widestWord(stage.name, track).toFixed(2)}
          >
            {#if n > 1}<span class="n" aria-hidden="true">{stage.num}</span><span class="vh"
                >Stage {i + 1} of {n}:
              </span>{/if}<span data-word="stages.{i}.name">{stage.name}</span>
          </h2>
          {#if stage.gloss}<p class="gloss" data-word="stages.{i}.gloss">{stage.gloss}</p>{/if}
          {#if stage.about}<p class="about" data-word="stages.{i}.about">{stage.about}</p>{/if}
          {#if holds(stage)}<p class="count num">{holds(stage)}</p>{/if}
          {#if stage.practices.length}
            <ol class="prs">
              {#each stage.practices.slice(0, shown) as one, k (k)}{@render practice(one)}{/each}
            </ol>
          {/if}
          {#if rest.length}
            <details class="more">
              <summary><span>{cap(word(rest.length))} more in this stage</span></summary>
              <ol class="prs">
                {#each rest as one, k (k)}{@render practice(one)}{/each}
              </ol>
            </details>
          {/if}
        </div>
      </div>
      <div class="walk" aria-hidden="true"></div>
    </section>
  {/each}

  <div class="day">
    {#if doc.guide}
      <section
        id="guide"
        class={['guide', !guideImage && 'alone']}
        data-part="guide"
        aria-label="Who leads this"
        tabindex="-1"
      >
        {#if guideImage}
          <img
            src={guideImage}
            srcset={getThumbnailSrcset(guideImage) || undefined}
            sizes="(max-width: 899px) 92vw, 36vw"
            alt={doc.guide.name}
            loading="lazy"
            decoding="async"
          />
        {/if}
        <div>
          {#if doc.guide.words}
            <blockquote class={quoteSize(doc.guide.words)} data-word="guide.words">{doc.guide.words}</blockquote>
          {/if}
          <p class="by">
            <b data-word="guide.name">{doc.guide.name}</b>
            <span><Leads role={doc.guide.role} /></span>
          </p>
        </div>
      </section>
    {/if}

    {#if doc.voices.length}
      <section id="voices" class="voices" data-part="voices" aria-label="What people said" tabindex="-1">
        {#each doc.voices as voice, i (i)}
          <figure>
            <blockquote data-word="voices.{voice.at}.text">{voice.text}</blockquote>
            {#if voice.by}<figcaption data-word="voices.{voice.at}.by">{voice.by}</figcaption>{/if}
          </figure>
        {/each}
      </section>
    {/if}

    <section id="price" class="cost" data-part="price" aria-labelledby="pt" tabindex="-1">
      <div>
        {#if ways && way}
          <h2 id="pt" class={total ? 'num' : 'vh'}>{total ? `${total}.` : 'The price'}</h2>
          {#if total}<p class="lead">{pace(doc)}</p>{/if}
          <form method="get" action={links.checkout}>
            {#if ways.length > 1}
              <fieldset>
                <legend>How to join</legend>
                {#each ways as one (one.pathId)}
                  <label>
                    <input
                      type="radio"
                      name={OFFER_PARAM}
                      value={one.pathId}
                      bind:group={choice.id}
                    />
                    <span class="wn">{one.name}</span>
                    <span class="wp num"><b>{one.price}</b> {one.per}</span>
                    <span class="wk">{one.keep}</span>
                  </label>
                {/each}
              </fieldset>
            {:else}
              <input type="hidden" name={OFFER_PARAM} value={way.pathId} />
              <p
                class="only dp-fit num"
                aria-live="polite"
                style:--em={priceWidth(way.price, way.per, track).toFixed(3)}
              >
                {way.price} <span class="per">{way.per}</span>
              </p>
              <p class="lead">{way.own ? `${way.name}. ` : ''}{way.keep}</p>
            {/if}
            <button class="go" type="submit">{way.button}</button>
            <p class="small">{STRIPE}</p>
          </form>
        {:else if stands}
          <h2 id="pt">{stands.head}</h2>
          {#if stands.text}<p class="lead">{stands.text}</p>{/if}
          {#if total}<p class="lead num">{total}.</p>{/if}
          {#if act}<p class="do"><a class="go" href={links.checkout}>{act.label}</a></p>{/if}
        {/if}
      </div>
      {#if doc.cover || way}
        <div class="then">
          {#if doc.cover}
            <div class="cover">
              <Cover cover={doc.cover} title={doc.title} sizes="(max-width: 899px) 92vw, 32vw" />
            </div>
          {/if}
          {#if way}
            <h3>When you have paid</h3>
            <ol>
              {#each afterPaying(doc, way.id) as step (step)}<li>{step}</li>{/each}
            </ol>
            {#if doubt}
              <h3>If you’re not sure</h3>
              <p>{doubt}</p>
            {/if}
          {/if}
        </div>
      {/if}
    </section>

    {#if doc.faq.length}
      <section id="faq" class="faq" data-part="faq" aria-labelledby="ft" tabindex="-1">
        <h2 id="ft">Questions</h2>
        {#each doc.faq as asked, i (i)}
          <details open={!i}>
            <summary><span data-word="faq.{asked.at}.question">{asked.q}</span></summary>
            <p data-word="faq.{asked.at}.answer">{asked.a}</p>
          </details>
        {/each}
      </section>
    {/if}

    <footer id="end" data-part="end">
      <a href={links.home}>{doc.org}</a>
      <a href={links.portals}>See the other portals</a>
      <a href="#start">Back to the first door</a>
    </footer>
  </div>

  <!-- Always within reach: where you are, and the way to the price. -->
  {#if n}
    <aside class="bar" data-off="" aria-label="Where you are, and the way to the price">
      <details class="where">
        <summary>
          <span class="vh">All the stages. You are in </span>
          {#if n <= MARKS}
            <span class="marks" aria-hidden="true">
              {#each doc.stages as _, i (i)}
                <i data-on={i === at ? '' : undefined} data-past={out || i < at ? '' : undefined}></i>
              {/each}
            </span>
            {#if at >= 0 && !out}
              <span class="num on-wide" aria-hidden="true">{doc.stages[at].num}</span>
              <span class="num on-tall">{at + 1} of {n}</span>
            {/if}
          {:else}<span class="num">{at < 0 ? cap(plural(n, 'stage')) : `${at + 1} of ${n}`}</span>{/if}
          <span class="name">
            {#if out}After the last door{:else}{doc.stages[at]?.name ?? 'The way in'}{/if}
          </span>
        </summary>
        <ol>
          <li><a href="#start"><span>The way in</span></a></li>
          {#each doc.stages as stage, i (i)}
            <li>
              <a href="#stage-{i + 1}" aria-current={i === at ? 'step' : undefined}>
                <span>{stage.name}</span>
                {#if holds(stage)}
                  <span class="num">{stage.min ? lasts(stage.min) : plural(stage.practices.length, 'practice')}</span>
                {/if}
              </a>
            </li>
          {/each}
          <li><a href="#price"><span>{ways ? 'The price' : 'Joining'}</span></a></li>
        </ol>
      </details>
      {#if act}<a class="go" href="#price">{act.label}</a>{/if}
    </aside>
  {/if}
</div>
