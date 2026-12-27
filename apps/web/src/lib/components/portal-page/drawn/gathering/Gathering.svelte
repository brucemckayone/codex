<!--
  @component Gathering: "The gathering", a portal's sales page

  The heavy line is you. It comes in alone, every practice joins it, it carries
  them down into the dark by itself, and it comes up as the button. Lines, and
  only lines, printed in the brand's own red on its own paper; in the dark the
  pair turns round.

  The words are here, whole, from the server: with no script the page reads
  from the title to the price, one part under another, and the way in is a
  form. `gathering.ts` then stands them where the lines leave them room
  (`[data-placed]`) and draws. A portal with no stages yet has no lines to
  gather: its words stay on the paper.

  Everything said is in `doc`; what each stage does to the line is worked out
  from how deep it is (`words.ts`).
-->
<script lang="ts">
  import {
    action,
    afterPaying,
    cap,
    holds,
    kindOf,
    lasts,
    PACE,
    plural,
    standing,
    STRIPE,
    sum,
    unsure,
    word,
  } from '$lib/portals/sales/facts';
  import type { DocPractice, DocStage } from '$lib/portals/sales/document';
  import Cover from '../Cover.svelte';
  import { keepDrawn } from '../keep-drawn.svelte';
  import Leads from '../Leads.svelte';
  import { priceWidth, widestWord } from '../letters';
  import { type DrawnPageProps, OFFER_PARAM } from '../props';
  import { wayIn } from '../way-in.svelte';
  import { gatheringColours } from './colours';
  import { startGathering } from './gathering';
  import {
    bandsOf,
    FEW,
    minutesOf,
    MOST,
    smaller,
    strandsOf,
    tellStages,
    titleOf,
  } from './words';

  const { doc, brand, signedIn, links, guideImage, film }: DrawnPageProps = $props();

  /** A sentence longer than this has no room in the overview. */
  const SHORT = 90;
  /** More stages than this have only a mark in the bar. */
  const MARKS = 6;

  const colours = $derived(gatheringColours(brand));
  const track = $derived(brand.head.track);
  const told = $derived(tellStages(doc.stages));
  const minutes = $derived(doc.stages.flatMap(minutesOf));
  const n = $derived(doc.stages.length);
  /** More than one stage: the way goes down into the dark, and back. */
  const night = $derived(n > 1);
  const deepest = $derived(told.findIndex((stage) => stage.role === 'deep'));
  const title = $derived(titleOf(doc.title, track));
  const act = $derived(action(doc));
  const stands = $derived(standing(doc));
  const total = $derived(sum(doc));
  const doubt = $derived(unsure(doc));
  const ways = $derived(doc.offer.state === 'open' ? doc.offer.ways : null);

  const choice = wayIn(() => ways);
  const way = $derived(choice.way);

  /** The part of the page that is being read. */
  let here = $state('');
  const at = $derived(doc.stages.findIndex((_, i) => here === `stage-${i + 1}`));

  const tale = $derived({
    stages: doc.stages.map(({ depth, image }, i) => ({ depth, image, ...told[i] })),
    names: doc.stages
      .flatMap((stage) => stage.practices)
      .map(({ title, min }) => (min ? [`${title}, ${lasts(min)}`, title] : [title])),
    minutes,
    guide: guideImage,
  });
  let root: HTMLElement | undefined = $state();
  keepDrawn({
    // With no stages yet there is nothing to gather.
    root: () => (n ? root : null),
    start(on) {
      return startGathering(on, {
        colours,
        tale: () => tale,
        at: (part) => {
          here = part;
        },
      });
    },
    news: () => [doc, guideImage],
  });

  const together = (practices: readonly DocPractice[]): number | null =>
    practices.reduce<number | null>(
      (all, { min }) => (all === null || min === null ? null : all + min),
      0
    );
</script>

{#snippet head(stage: DocStage, gloss: string | null)}
  <div class={['head', !gloss && 'only']}>
    <h2
      class="name"
      id="n{stage.i + 1}"
      style:--k={gloss ? undefined : smaller(stage.name, 20).toFixed(2)}
      style:--em={gloss ? undefined : widestWord(stage.name, track).toFixed(2)}
    >
      {#if night}<span class="vh">Stage {stage.i + 1} of {n}: </span>{/if}<span
        data-word="stages.{stage.i}.name">{stage.name}</span
      >
    </h2>
    {#if gloss}{@render glossOf(stage.i, gloss, 38)}{/if}
  </div>
{/snippet}

{#snippet glossOf(i: number, gloss: string, easy: number)}
  <p
    class="gloss"
    data-word="stages.{i}.gloss"
    style:--k={smaller(gloss, easy).toFixed(2)}
    style:--em={widestWord(gloss, track).toFixed(2)}
  >
    {gloss}
  </p>
{/snippet}

{#snippet about(stage: DocStage)}
  {#if stage.about}<div class="say"><p class="about" data-word="stages.{stage.i}.about">{stage.about}</p></div>{/if}
{/snippet}

{#snippet practice(one: DocPractice)}
  <h3>{one.title}</h3>
  <p class="kind num">{kindOf(one)}</p>
{/snippet}

{#snippet practices({ practices: all }: DocStage)}
  {@const shown = all.length > MOST ? FEW : all.length}
  {@const rest = all.slice(shown)}
  {@const min = together(rest)}
  {#if all.length}
    <ol class="prs">
      {#each all.slice(0, shown) as one, k (k)}
        <li class="pr">{@render practice(one)}</li>
      {/each}
      {#if rest.length}
        <li class="pr">
          <details class="more">
            <summary>
              <b><span>And {word(rest.length)} more</span><span>Show fewer</span></b>
              {#if min}<span class="num">{lasts(min)}</span>{/if}
            </summary>
            <ol>
              {#each rest as one, k (k)}<li>{@render practice(one)}</li>{/each}
            </ol>
          </details>
        </li>
      {/if}
    </ol>
  {/if}
{/snippet}

{#snippet changed()}
  {#if doc.after.length}
    <ul class="after">
      {#each doc.after as { text, at }, i (i)}<li data-word="after.{at}">{text}</li>{/each}
    </ul>
  {/if}
{/snippet}

{#snippet stageOf(stage: DocStage)}
  {@const { role, step } = told[stage.i]}
  {@const id = stage.i + 1}
  {#if role === 'return'}
    <section
      id="stage-{id}"
      class="stage return"
      data-part="stage-{id}"
      aria-labelledby="n{id}"
      tabindex="-1"
    >
      <div class="turn">
        <div class="sky">
          <canvas class="light" aria-hidden="true"></canvas>
          <div class="up">{@render head(stage, stage.gloss)}{@render changed()}</div>
        </div>
      </div>
      <div class="home">
        {@render about(stage)}
        {@render practices(stage)}
        {#if stage.image}
          <canvas class="there" data-src={stage.image} aria-hidden="true"></canvas>
        {/if}
      </div>
    </section>
  {:else}
    <section
      id="stage-{id}"
      class={[
        'stage',
        role,
        !night && 'alone',
        step && `${step.form} to-${step.side} from-${step.was}`,
      ]}
      data-part="stage-{id}"
      aria-labelledby="n{id}"
      tabindex="-1"
    >
      <!-- What is done in the deepest stage is told below it, alone (.low). -->
      {@render head(stage, role === 'deep' ? null : stage.gloss)}
      {@render about(stage)}
      {@render practices(stage)}
    </section>
  {/if}
{/snippet}

{#snippet lowest(i: number, gloss: string | null)}
  <div class="low">{#if gloss}{@render glossOf(i, gloss, 26)}{/if}</div>
{/snippet}

{#snippet guideOf()}
  {#if doc.guide}
    <section
      id="guide"
      class={['guide', !night && 'day', !guideImage && 'bare']}
      data-part="guide"
      aria-label="Who leads this"
      tabindex="-1"
    >
      {#if guideImage}
        <!-- What is drawn in lines beside the words, for a screen reader, and for everybody until it is drawn. -->
        <img class="portrait" src={guideImage} alt={doc.guide.name} crossorigin="anonymous" />
      {/if}
      {#if doc.guide.words}
        <blockquote>
          <p style:--k={smaller(doc.guide.words, 120).toFixed(2)} data-word="guide.words">{doc.guide.words}</p>
        </blockquote>
      {/if}
      <p class="by">
        <b data-word="guide.name">{doc.guide.name}</b>
        <Leads role={doc.guide.role} />
      </p>
    </section>
  {/if}
{/snippet}

<div
  bind:this={root}
  class={['dp-gathering', !n && 'bare']}
  data-here={here || 'start'}
  style:--ink={brand.ink}
  style:--words={brand.words}
  style:--paper={brand.paper}
  style:--night={colours.night}
  style:--bone={colours.bone}
  style:--primary={brand.primary}
  style:--on-primary={brand.onPrimary}
  style:--radius={brand.radius}
  style:--font-head={brand.head.family}
  style:--font-body={brand.body}
  style:--head-weight={brand.head.weight}
  style:--track="{track}em"
  style:--strands={strandsOf(minutes)}
>
  <!-- The ground, the photographs, and the lines (`paint.ts`). The last two shapes are the line that is touched and its name. -->
  <div class="art" aria-hidden="true">
    <svg class="planes"><defs></defs><g></g></svg>
    <div class="pics"></div>
    <svg class="held">
      <defs>
        <radialGradient id="gathering-run" gradientUnits="userSpaceOnUse">
          <stop offset="0" />
          <stop offset=".96" />
          <stop offset="1" stop-opacity="0" />
        </radialGradient>
        <path id="gathering-ride" class="ride" />
        <clipPath id="gathering-first" class="first"><rect width="100%" /></clipPath>
      </defs>
      <g></g>
      <path class="lit" fill="url(#gathering-run)" clip-path="url(#gathering-first)" />
      <text class="spoken"><textPath href="#gathering-ride"></textPath></text>
    </svg>
  </div>

  <section id="start" data-part="start" aria-labelledby="title" tabindex="-1">
    <nav class="top" aria-label={doc.org}>
      <a href={links.home}>{doc.org}</a>
      {#if signedIn}<a href={links.you}>You</a>{:else}<a href={links.signIn}>Sign in</a>{/if}
    </nav>
    <h1
      id="title"
      class={[
        title.one && 'one',
        title.many && 'many',
        title.roomy && 'roomy',
        title.hangs.wide && 'hangs',
        title.hangs.phone && 'hangs-tall',
      ]}
      style:--wide={title.wide.toFixed(1)}
      style:--phone={title.phone.toFixed(1)}
    >
      {#each title.places as lines, p (p)}
        {#if p}{' '}{/if}<span class={['row', title.one || p ? 'r2' : 'r1']}
          >{#each lines as line, i (i)}{#if i}{' '}{/if}<span class="wl"
              >{#each line as words, k (k)}{#if k}{' '}{/if}<span class="pl">{words}</span>{/each}</span
            >{/each}</span
        >
      {/each}
    </h1>
    <div class="small">
      <div class="lede">
        {#if doc.line}
          <p class="line" style:--k={Math.max(0.76, smaller(doc.line, 85)).toFixed(2)}>
            <!-- A piece of its own: what passes over it lays a pale copy beside it (over.ts). -->
            <span data-word="line">{doc.line}</span>
          </p>
        {/if}
        {#if minutes.length}
          <p class="how">
            Each line is a practice. <button type="button" class="touch">Touch one.</button>
          </p>
        {/if}
      </div>
      <div class="door">
        {#if act}<p class="buy"><a class="go" href="#price">{act.label}</a></p>
        {:else if stands}<p class="buy not">{stands.head}</p>{/if}
        {#if doc.film}
          <p class="film">
            <button class="play" type="button" data-wait={film ? undefined : ''} onclick={film?.play}>
              <i aria-hidden="true"></i><span>{film?.label ?? 'Watch the film'}</span>
            </button>
          </p>
        {/if}
        {#if act?.second}<p class="once num">{act.second}</p>{/if}
        {#if total || doc.guide}
          <p class="facts num">
            {#if total}<span class="sum">{total}</span>{/if}
            {#if doc.guide}<span>Led by {doc.guide.name}</span>{/if}
          </p>
        {/if}
      </div>
    </div>
  </section>

  {#if doc.forYou}
    <section id="why" class="before" data-part="why" aria-label="Who it is for" tabindex="-1">
      <p class="for" style:--k={smaller(doc.forYou.say, 105).toFixed(2)} data-word="forYou">{doc.forYou.say}</p>
      {#if doc.forYou.more}<p class="more-of" data-word="forYou">{doc.forYou.more}</p>{/if}
    </section>
  {/if}

  {#if night}
    <nav
      id="whole"
      class={['whole', bandsOf(doc.stages)]}
      data-part="whole"
      aria-label="The whole portal, stage by stage"
      tabindex="-1"
    >
      <h2 class="vh">The whole portal</h2>
      <ol>
        {#each doc.stages as stage, i (i)}
          <li>
            <a class="band" href="#stage-{i + 1}">
              <b>{stage.name}</b>
              <span class="num">{holds(stage)}</span>
              {#if stage.gloss && stage.gloss.length <= SHORT}<em>{stage.gloss}</em>{/if}
            </a>
          </li>
        {/each}
      </ol>
    </nav>
  {/if}

  {#each doc.stages as stage, i (i)}
    {#if i === deepest && told[i - 1]?.role !== 'down'}<div class="fall" aria-hidden="true"></div>{/if}
    {@render stageOf(stage)}
    {#if i === deepest}
      {@render lowest(i, stage.gloss)}
      {@render guideOf()}
    {:else if night && deepest < 0 && i === 0}
      <div class="fall" aria-hidden="true"></div>
      {@render lowest(i, null)}
      {@render guideOf()}
    {/if}
  {/each}

  {#if !night}
    {@render guideOf()}
    {#if doc.after.length}
      <section id="after" class="close" data-part="after" aria-label="What will be different" tabindex="-1">
        {@render changed()}
      </section>
    {/if}
  {/if}

  {#if doc.voices.length}
    <section id="voices" class="voices" data-part="voices" aria-labelledby="vt" tabindex="-1">
      <h2 id="vt">What people said</h2>
      {#each doc.voices as voice, i (i)}
        <figure>
          <blockquote data-word="voices.{voice.at}.text">{voice.text}</blockquote>
          {#if voice.by}<figcaption data-word="voices.{voice.at}.by">{voice.by}</figcaption>{/if}
        </figure>
      {/each}
    </section>
  {/if}

  <section
    id="price"
    class={['price', ways ? ways.length === 1 && 'single' : 'mine']}
    data-part="price"
    aria-labelledby="pt"
    tabindex="-1"
  >
    {#if ways && way}
      <h2 class="vh" id="pt">The price</h2>
      <form class="pay" method="get" action={links.checkout}>
        {#if ways.length > 1}
          <fieldset class="ways">
            <legend class="vh">How to join</legend>
            {#each ways as one (one.pathId)}
              <label class="way">
                <input
                  type="radio"
                  name={OFFER_PARAM}
                  value={one.pathId}
                  bind:group={choice.id}
                />
                <i aria-hidden="true"></i>
                <b>{one.name}</b>
                <span class="num">{one.price} {one.per}</span>
                <small>{one.keep}</small>
              </label>
            {/each}
          </fieldset>
        {:else}
          <!-- One way in: its price stands below, and what it brings beside it. -->
          <input type="hidden" name={OFFER_PARAM} value={way.pathId} />
          {#if way.own}<p class="own">{way.name}</p>{/if}
        {/if}
        <p
          class="sumup dp-fit num"
          aria-live="polite"
          style:--em={priceWidth(way.price, way.per, track).toFixed(3)}
        >
          <span>{way.price}</span> <span class="per">{way.per}</span>
        </p>
        <p class="join"><button class="go" type="submit">{way.button}</button></p>
      </form>
    {:else if stands}
      <div class="pay">
        <h2 id="pt" style:--k={smaller(stands.head, 24).toFixed(2)}>{stands.head}</h2>
        {#if stands.text}<p class="next">{stands.text}</p>{/if}
        {#if act}<p class="join"><a class="go" href={links.checkout}>{act.label}</a></p>{/if}
      </div>
    {/if}
    <div class="get">
      {#if doc.cover}
        <Cover cover={doc.cover} title={doc.title} sizes="(max-width: 759px) 92vw, 32vw" />
      {/if}
      {#if total}<p class="num">{total}. {PACE}</p>{/if}
    </div>
    {#if ways && way}
      <div class="told">
        <h3 class="vh">What happens next</h3>
        <ol>
          {#each afterPaying(doc, way.id) as step (step)}<li>{step}</li>{/each}
        </ol>
        <p>{STRIPE}</p>
        {#if doubt}<p>{doubt}</p>{/if}
      </div>
    {/if}
  </section>

  {#if doc.faq.length || doc.needs}
    <section id="faq" class="faq" data-part="faq" aria-labelledby="ft" tabindex="-1">
      <h2 id="ft">{doc.faq.length ? 'Questions' : 'Before you begin'}</h2>
      {#if doc.needs}
        <div>
          <h3>What do I need?</h3>
          <p data-word="needs">{doc.needs}</p>
        </div>
      {/if}
      {#each doc.faq as asked, i (i)}
        <div>
          <h3 data-word="faq.{asked.at}.question">{asked.q}</h3>
          <p data-word="faq.{asked.at}.answer">{asked.a}</p>
        </div>
      {/each}
    </section>
  {/if}

  <footer id="end" data-part="end">
    <p class="org"><a href={links.home}>{doc.org}</a></p>
    <p>
      <a href={links.portals}>See the other portals</a>
      <a href="#start">Back to the beginning</a>
    </p>
  </footer>

  <!-- The ground you carry with you: where you are, and the way to the price. One stage and nothing to buy is neither. -->
  {#if night || (n && act)}
    <aside class="dock" aria-label="Where you are, and the way to the price">
      {#if night}
        <nav class={['plan', n > MARKS && 'many']} aria-label="Stages">
          {#each doc.stages as stage, i (i)}
            <a
              href="#stage-{i + 1}"
              aria-current={i === at ? 'step' : undefined}
              style:--min={stage.min ?? 20}
            >
              <i aria-hidden="true"></i><span>{stage.name}</span>
            </a>
          {/each}
        </nav>
        <a class="here" href="#whole">
          {#if at < 0}{cap(plural(n, 'stage'))}
          {:else}<span>{doc.stages[at].name}<small>{at + 1} of {n}</small></span>{/if}
        </a>
      {/if}
      {#if act}<a class="go" href="#price">{act.label}</a>{/if}
    </aside>
  {/if}

  <p class="heard vh" role="status"></p>
</div>
