<!--
  @component Between: "Between", a portal's sales page

  Two slabs of stone stand close together, and a warm light comes through the
  gap. You walk along them: each stage is a slab, and the gap before it lets in
  as much light as there is at that depth. At the lowest it is a slit, held
  open by a stone. Then it gets light, and the last gap is wider than the
  screen: the way in stands in it.

  The words are here, whole, from the server: with no script this is one page
  read downwards, and the way in is a form. `between.ts` then puts each piece
  of writing (`.on`, by its key in `data-k`) on its slab. What is broken into
  lines there (`.say`, or a piece's own text) has one text in it and nothing
  else.

  `data-rest` is a piece that is there when somebody asks for it, `data-part` a
  part of the page.
-->
<script lang="ts">
  import {
    action,
    afterPaying,
    holds,
    kindOf,
    pace,
    standing,
    STRIPE,
    sum,
    unsure,
    word,
  } from '$lib/portals/sales/facts';
  import type { DocPractice, DocStage } from '$lib/portals/sales/document';
  import { SvelteSet } from 'svelte/reactivity';
  import Cover from '../Cover.svelte';
  import { keepDrawn } from '../keep-drawn.svelte';
  import Leads from '../Leads.svelte';
  import { priceWidth } from '../letters';
  import { type DrawnPageProps, OFFER_PARAM } from '../props';
  import { wayIn } from '../way-in.svelte';
  import { startBetween } from './between';
  import { betweenColours } from './colours';
  import { lowestOf } from './story';
  import { columnsOf, longOf, riftOf, SHOWN, tellStages, USUAL } from './words';

  const { doc, brand, signedIn, links, guideImage, film }: DrawnPageProps = $props();

  const colours = $derived(betweenColours(brand));
  const n = $derived(doc.stages.length);
  const act = $derived(action(doc));
  const stands = $derived(standing(doc));
  const total = $derived(sum(doc));
  const doubt = $derived(unsure(doc));
  const ways = $derived(doc.offer.state === 'open' ? doc.offer.ways : null);
  /** Where the guide speaks: in the darkest stage, or with their name where there is none. */
  const lowest = $derived(lowestOf(doc.stages));

  /** The stages somebody has asked to see all of. */
  const open = new SvelteSet<number>();
  const told = $derived(tellStages(doc.stages, open));

  const choice = wayIn(() => ways);
  const way = $derived(choice.way);

  /** The window the questions were last put in columns for. */
  let screen = $state.raw(USUAL);
  const asked = $derived(columnsOf(doc.faq, screen));

  /** The part of the page that is being read. */
  let here = $state('');
  const at = $derived(doc.stages.findIndex((_, i) => here === `stage-${i + 1}`));

  let root: HTMLElement | undefined = $state();
  keepDrawn({
    root: () => (n ? root : null),
    start(on) {
      return startBetween(on, {
        colours,
        track: brand.head.track,
        doc: () => doc,
        told: () => told,
        asked: () => asked,
        seen: (now) => {
          // Only where they stand otherwise in it: another size is not news by itself.
          if (JSON.stringify(columnsOf(doc.faq, now)) !== JSON.stringify(asked)) screen = now;
        },
        guideImage: () => guideImage,
        at: (part) => {
          here = part;
        },
      });
    },
    news: () => [doc, guideImage, way, told, asked, film],
  });
</script>

{#snippet practice(one: DocPractice, i: number, k: number)}
  <li
    class="on pr"
    data-k="s{i}.{k + 1}"
    data-rest={k >= told[i].shown ? '' : undefined}
    data-new={k === SHOWN && open.has(i) ? i : undefined}
  >
    <h3 tabindex="-1">{one.title}</h3>
    <p class="kind num">{kindOf(one)}</p>
  </li>
{/snippet}

{#snippet guideSays(words: string, name: string | null)}
  <blockquote class="on words" data-k="words" data-long={longOf(words, 130, 200)}>
    <p data-word="guide.words">{words}</p>
    {#if name}<footer>{name}, who leads it</footer>{/if}
  </blockquote>
{/snippet}

{#snippet stageOf(stage: DocStage)}
  {@const { i, name, gloss, about, image, practices } = stage}
  {@const { brief, more } = told[i]}
  {@const held = holds(stage)}
  <section
    id="stage-{i + 1}"
    class="stage"
    data-part="stage-{i + 1}"
    aria-labelledby="n{i + 1}"
    tabindex="-1"
  >
    {#if image}<div class="on shot" data-k="s{i}.shot" aria-hidden="true"></div>{/if}
    <h2 id="n{i + 1}" class={['on', gloss ? 'title' : 'big']} data-k="s{i}.name"><span class="say" data-word="stages.{i}.name">{name}</span></h2>
    {#if gloss}<p class="on big" data-k="s{i}.gloss" data-word="stages.{i}.gloss">{gloss}</p>{/if}
    <div class="on about" data-k="s{i}.about" data-rest={brief ? '' : undefined} tabindex="-1">
      {#if about}<p data-word="stages.{i}.about">{about}</p>{/if}
      {#if n > 1 || held}
        <p class="sum num">
          {#if n > 1}Stage {word(i + 1)} of {word(n)}.{' '}{/if}{held ? `${held}.` : ''}
        </p>
      {/if}
    </div>
    {#if i === lowest && doc.guide?.words}{@render guideSays(doc.guide.words, doc.guide.name)}{/if}
    {#if practices.length}
      <ol class="prs">
        {#each practices as one, k (k)}{@render practice(one, i, k)}{/each}
      </ol>
    {/if}
    {#if more}
      <p class="on more" data-k="s{i}.more">
        <button
          class="play"
          type="button"
          data-more={i}
          aria-expanded={open.has(i)}
          onclick={() => (open.has(i) ? open.delete(i) : open.add(i))}
        >
          <span>{more}</span>
        </button>
      </p>
    {/if}
  </section>
{/snippet}

{#snippet go(says: 'label' | 'brief')}
  {#if act}<a class="go" href="#price">{act[says]}</a>{/if}
{/snippet}

<div
  bind:this={root}
  class={['dp-between', !n && 'bare', n > 6 && 'lots']}
  data-here={here || 'start'}
  style:--ink={brand.ink}
  style:--words={brand.words}
  style:--paper={brand.paper}
  style:--lit={colours.lit}
  style:--primary={brand.primary}
  style:--on-primary={brand.onPrimary}
  style:--radius={brand.radius}
  style:--font-head={brand.head.family}
  style:--font-body={brand.body}
  style:--head-weight={brand.head.weight}
  style:--track="{brand.head.track}em"
>
  <!-- As tall as the screen while a phone's own bars are in the way. -->
  <div class="probe" aria-hidden="true"></div>

  <section id="start" data-part="start" aria-labelledby="title" tabindex="-1">
    <nav class="top" aria-label={doc.org}>
      <a class="on org" data-k="org" href={links.home}>{doc.org}</a>
      {#if signedIn}
        <a class="on in" data-k="in" href={links.you}>You</a>
      {:else}<a class="on in" data-k="in" href={links.signIn}>Sign in</a>{/if}
    </nav>
    <h1 id="title"><span class="full t">{doc.title}</span><span class="cells" aria-hidden="true"></span></h1>
    {#if doc.line}<p class="on line" data-k="line" data-word="line">{doc.line}</p>{/if}
    <div class="on offer" data-k="offer">
      {@render go('label')}
      {#if act?.second}<p class="once num">{act.second}</p>{/if}
      {#if stands}<p class="once">{stands.head}</p>{/if}
      {#if doc.film}
        <button class="play" type="button" data-wait={film ? undefined : ''} onclick={film?.play}>
          <i aria-hidden="true"></i><span>{film?.label ?? 'Watch the film'}</span>
        </button>
      {/if}
    </div>
    {#if total || doc.guide}
      <p class="on facts num" data-k="facts">
        {#if total}<span>{total}</span>{/if}
        {#if doc.guide}<span>Led by {doc.guide.name}</span>{/if}
      </p>
    {/if}
  </section>

  {#if doc.forYou}
    <section id="why" data-part="why" aria-label="Who it is for" tabindex="-1">
      <p class="on for" data-k="for" data-word="forYou">{doc.forYou.say}</p>
      {#if doc.forYou.more}<p class="on more-of" data-k="more" data-word="forYou">{doc.forYou.more}</p>{/if}
    </section>
  {/if}

  {#if n > 1}
    <!-- The whole way on one slab: the light is cut to its shape. -->
    <section id="whole" data-part="whole" aria-labelledby="wt" tabindex="-1">
      <h2 id="wt" class="on all num" data-k="all">
        {#each (total ?? '').split(/, (?=\d)/) as part, i (i)}{#if i}<br />{/if}{part}{i ? '' : '.'}{/each}
      </h2>
      <ol class="steps">
        {#each doc.stages as stage, i (i)}
          <li class="on step" data-k="step.{i}">
            <a href="#stage-{i + 1}">
              {#if stage.gloss}<span class="st-name">{stage.name}</span>{/if}
              <b>{stage.gloss ?? stage.name}</b>
              {#if holds(stage)}<span class="num">{holds(stage)}</span>{/if}
            </a>
          </li>
        {/each}
      </ol>
    </section>
  {/if}

  {#each doc.stages as stage, i (i)}{@render stageOf(stage)}{/each}

  {#if doc.after.length}
    <section id="after" data-part="after" aria-label="What will be different" tabindex="-1">
      <div class="on after" data-k="after" data-long={longOf(doc.after.map(({ text }) => text).join(''), 170, 230)}>
        <h2>Afterwards</h2>
        <ul>
          {#each doc.after as { text, at }, i (i)}<li data-word="after.{at}">{text}</li>{/each}
        </ul>
      </div>
    </section>
  {/if}

  {#if doc.guide || doc.voices.length}
    <section
      id="guide"
      data-part="guide"
      aria-label={doc.guide ? 'Who leads this' : 'What people said'}
      tabindex="-1"
    >
      {#if doc.guide}
        {#if guideImage}
          <!-- What the light shows on the slab, for a screen reader, and for everybody until it does. -->
          <img class="portrait" src={guideImage} alt={doc.guide.name} crossorigin="anonymous" />
        {/if}
        <div class="on lead" data-k="lead" data-long={longOf(doc.guide.name + (doc.guide.role ?? ''), 48, 90)}>
          <h2 data-word="guide.name">{doc.guide.name}</h2>
          <p class="by"><Leads role={doc.guide.role} /></p>
        </div>
        {#if lowest < 0 && doc.guide.words}{@render guideSays(doc.guide.words, null)}{/if}
      {/if}
      {#each doc.voices as voice, i (i)}
        <blockquote
          class="on voice"
          data-k="voice.{i}"
          data-part={i ? undefined : 'voices'}
          data-long={longOf(voice.text, 120, 300)}
        >
          <p data-word="voices.{voice.at}.text">{voice.text}</p>
          {#if voice.by}<footer data-word="voices.{voice.at}.by">{voice.by}</footer>{/if}
        </blockquote>
      {/each}
    </section>
  {/if}

  <section id="price" data-part="price" aria-label={ways ? 'The price' : 'Joining'} tabindex="-1">
    <h2 class="on whole" data-k="whole">{doc.title}</h2>
    {#if ways && way}
      <form id="ways" class="on ways" data-k="ways" method="get" action={links.checkout}>
        {#if ways.length > 1}
          <fieldset>
            <legend class="vh">How to join</legend>
            {#each ways as one (one.pathId)}
              <label class="way">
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
          {#if way.own}<p class="wn">{way.name}</p>{/if}
          <p
            class="cost dp-fit num"
            aria-live="polite"
            style:--em={priceWidth(way.price, way.per, brand.head.track).toFixed(3)}
          >
            {way.price} <span class="per">{way.per}</span>
          </p>
          <p class="wk">{way.keep}</p>
        {/if}
        <div class="do">
          <button class="go" type="submit">{way.button}</button>
          <p class="small">{STRIPE}</p>
        </div>
      </form>
    {:else if stands}
      <div id="ways" class="on ways" data-k="ways">
        <p class="mine">{stands.head}</p>
        {#if stands.text}<p>{stands.text}</p>{/if}
        {#if act}<p class="do"><a class="go" href={links.checkout}>{act.label}</a></p>{/if}
      </div>
    {/if}
    {#if total}
      <div class="on costs num" data-k="costs">
        <p>{total}.</p>
        <p>{pace(doc)}</p>
      </div>
    {/if}
    {#if way}
      <div class="on then" data-k="then">
        <h3>When you have paid</h3>
        <ol>
          {#each afterPaying(doc, way.id) as step (step)}<li>{step}</li>{/each}
        </ol>
      </div>
    {/if}
    {#if doc.needs}
      <div class="on needs" data-k="needs">
        <h3>What you need</h3>
        <p data-word="needs">{doc.needs}</p>
      </div>
    {/if}
    {#if way && doubt}
      <div class="on sure" data-k="sure">
        <h3>If you’re not sure</h3>
        <p>{doubt}</p>
      </div>
    {/if}
    {#if doc.cover}
      <div class="on cover" data-k="cover">
        <Cover cover={doc.cover} title={doc.title} sizes="(max-width: 899px) 62vw, 26vw" />
      </div>
    {/if}
  </section>

  <section id="faq" data-part="faq" aria-label={doc.faq.length ? 'Questions' : 'The end'} tabindex="-1">
    {#each asked as column, k (k)}
      <div class="on faq" data-k="faq.{k}">
        {#if !k}<h2>Questions</h2>{/if}
        {#each column as i (i)}
          <details name="faq" open={!i} style:--rift={riftOf(i + 1)}>
            <summary><span data-word="faq.{doc.faq[i].at}.question">{doc.faq[i].q}</span></summary>
            <p data-word="faq.{doc.faq[i].at}.answer">{doc.faq[i].a}</p>
          </details>
        {/each}
      </div>
    {/each}
    <footer class="on end" data-k="end">
      <a class="space" href={links.home}>{doc.org}</a>
      <a href={links.portals}>See the other portals</a>
      <a href="#start">Back to the beginning</a>
    </footer>
  </section>

  <!-- Always in reach: where you are, and the way to the price. -->
  {#if n}
    <aside class="bar" aria-label="Where you are, and the way to the price">
      <a class="here" href={n > 1 ? '#whole' : '#stage-1'}>
        <span class="vh">You are in </span>
        <span>
          {#if at >= 0}{doc.stages[at].name}{#if n > 1}<span class="wide">, {word(at + 1)} of {word(n)}</span>{/if}
          {:else}<span class="wide">All the</span>{' '}stages{/if}
        </span>
      </a>
      {@render go('brief')}
    </aside>
  {/if}
</div>
