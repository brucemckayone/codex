<!--
  @component Touch: "Where you touch", a portal's sales page

  The tree is the person. It stands far off in the light, the wall closes and
  hides it, a hand resting in the dark finds it still there, and at the end
  the reader stands beside it. Near is the wall, earth in the brand's red; far
  is the place, on the brand's paper. A hand does one thing everywhere: the
  opening that is already there gives way towards it.

  The words are here, whole, from the server: with no script the page reads
  from the title to the price, and the way in is a form. `touch.ts` then opens
  the wall. A portal with no stages yet has no wall to open: its words stand on
  the paper.

  Everything said is in `doc`; what each part of the wall does is worked out
  from its stages (`words.ts`).
-->
<script lang="ts">
  import {
    action,
    afterPaying,
    holds,
    kindOf,
    ordinal,
    pace,
    plural,
    standing,
    STRIPE,
    sum,
    unsure,
    word,
  } from '$lib/portals/sales/facts';
  import type { DocStage } from '$lib/portals/sales/document';
  import Cover from '../Cover.svelte';
  import { keepDrawn } from '../keep-drawn.svelte';
  import { letterWidth } from '../letters';
  import Leads from '../Leads.svelte';
  import { type DrawnPageProps, OFFER_PARAM } from '../props';
  import BigWords from './BigWords.svelte';
  import { hex } from '../colour';
  import { wayIn } from '../way-in.svelte';
  import { touchColours } from './colours';
  import { startTouch } from './touch';
  import TwoInk from './TwoInk.svelte';
  import { opennessOf, type Wall, wallsOf } from './words';

  const { doc, brand, signedIn, links, guideImage, film }: DrawnPageProps = $props();

  /** A stage with more practices than this shows these, and the rest are one press away. */
  const FEW = 5;
  /** More stages than this are set short, and take turns at which side they stand on. */
  const MANY = 6;
  /** Past this many, a mark for each would lie over the words: on a phone, and on any screen. */
  const MARKS = { phone: 4, wide: MANY };

  const colours = $derived(touchColours(brand));
  const track = $derived(brand.head.track);
  const walls = $derived(wallsOf(doc.stages));
  const deepest = $derived(walls.indexOf('shut'));
  const overs = $derived(walls.flatMap((wall, i) => (wall === 'over' ? [i] : [])));
  const many = $derived(doc.stages.length > MANY);
  const act = $derived(action(doc));
  const stands = $derived(standing(doc));
  const total = $derived(sum(doc));
  const doubt = $derived(unsure(doc));
  const ways = $derived(doc.offer.state === 'open' ? doc.offer.ways : null);
  /** The wall lifts at the last stage. With one stage only, it lifts after it. */
  const late = $derived(
    doc.stages.length === 1 ? (doc.after.length ? 'after' : 'price') : null
  );

  const choice = wayIn(() => ways);
  const way = $derived(choice.way);

  /** The part of the page that is being read. */
  let here = $state('');
  const at = $derived(doc.stages.findIndex((_, i) => here === `stage-${i + 1}`));

  let root: HTMLElement | undefined = $state();
  keepDrawn({
    // A portal with no stages yet has no wall to open.
    root: () => (doc.stages.length ? root : null),
    start(on) {
      return startTouch(on, brand, (part) => {
        here = part;
      });
    },
    news: () => [doc, guideImage],
  });

  const sideOf = (i: number, wall: Wall) => {
    if (!many || wall !== 'over') return '';
    return overs.indexOf(i) % 2 ? 'short odd' : 'short even';
  };
</script>

{#snippet practices(stage: DocStage, from: number, to?: number)}
  <ol class="rows">
    {#each stage.practices.slice(from, to) as practice, k (k)}
      <li class="row">
        <h3>{practice.title}</h3>
        <p class="kind num">{kindOf(practice)}</p>
      </li>
    {/each}
  </ol>
{/snippet}

{#snippet stageOf(stage: DocStage, wall: Wall)}
  {@const n = stage.i + 1}
  {@const low = overs.indexOf(stage.i)}
  {@const cut = stage.practices.length > FEW + 1 ? FEW : stage.practices.length}
  {@const rest = stage.practices.length - cut}
  {@const held = holds(stage)}
  <section
    id="stage-{n}"
    class={['stage', wall, sideOf(stage.i, wall)]}
    style:--low={low < 0 ? undefined : (low / overs.length).toFixed(2)}
    data-part="stage-{n}"
    data-pic={stage.image}
    aria-labelledby="n{n}"
    tabindex="-1"
  >
    {#if wall !== 'beside'}<i
        class="open"
        data-open={wall}
        data-pic={wall === 'shut' ? undefined : stage.image}
      ></i>{/if}
    {#if stage.image}<i class="pic"></i>{/if}
    <div class="head">
      {#if stage.gloss}
        <h2 class="name" id="n{n}">
          {#if wall === 'beside'}<TwoInk text={stage.name} word="stages.{stage.i}.name" />
          {:else}<span data-word="stages.{stage.i}.name">{stage.name}</span>{/if}
        </h2>
        <BigWords id="g{n}" tag="p" sentence text={stage.gloss} word="stages.{stage.i}.gloss" {track} />
      {:else}
        <BigWords id="n{n}" alone text={stage.name} word="stages.{stage.i}.name" {track} />
      {/if}
      {#if wall === 'shut'}
        <button class="press rest" type="button" data-rest data-hand>Rest your hand here</button>
      {/if}
      <div class="about">
        {#if stage.about}<p data-word="stages.{stage.i}.about">{stage.about}</p>{/if}
        {#if doc.stages.length > 1 || held}
          <p class="sum num">
            {#if doc.stages.length > 1}The {ordinal(stage.i)} of {plural(doc.stages.length, 'stage')}.{/if}
            {held ? `${held}.` : ''}
          </p>
        {/if}
      </div>
    </div>
    {#if cut}{@render practices(stage, 0, cut)}{/if}
    {#if rest}
      <details class="more">
        <summary><span>Show the other {word(rest)}</span><span>Show fewer</span></summary>
        {@render practices(stage, cut)}
      </details>
    {/if}
  </section>
{/snippet}

{#snippet needed()}
  {#if doc.needs}<p class="needs"><b>Have ready.</b> <span data-word="needs">{doc.needs}</span></p>{/if}
{/snippet}

{#snippet lifting()}<i class="open" data-open="lifting"></i>{/snippet}

<div
  bind:this={root}
  class={['dp-touch', !doc.stages.length && 'bare']}
  data-here={here || 'start'}
  style:--wall={hex(colours.wall(0))}
  style:--left={brand.ink}
  style:--words={brand.words}
  style:--pale={brand.paper}
  style:--primary={brand.primary}
  style:--on-primary={brand.onPrimary}
  style:--radius={brand.radius}
  style:--font-head={brand.head.family}
  style:--font-body={brand.body}
  style:--head-weight={brand.head.weight}
  style:--track="{track}em"
>
  <section id="start" data-part="start" aria-labelledby="title" tabindex="-1">
    <i class="open" data-open="start"></i>
    <nav class="top" aria-label={doc.org}>
      <a href={links.home}><TwoInk text={doc.org} /></a>
      {#if signedIn}<a href={links.you}><TwoInk text="You" /></a>
      {:else}<a href={links.signIn}><TwoInk text="Sign in" /></a>{/if}
    </nav>
    <BigWords id="title" tag="h1" text={doc.title} {track} />
    <div class="under">
      {#if doc.line}<p class="line"><TwoInk text={doc.line} word="line" /></p>{:else}<span></span>{/if}
      <div class="door">
        {#if act}<a class="press go" href="#ways">{act.label}</a>
        {:else if stands}<p><TwoInk text={stands.head} /></p>{/if}
        <p class="also">
          {#if act?.second}<span class="num"><TwoInk text={act.second} /></span>{/if}
          {#if doc.film}
            <button class="press play" type="button" data-wait={film ? undefined : ''} onclick={film?.play}>
              <TwoInk>
                <i aria-hidden="true"></i><span>{film?.label ?? 'Watch the film'}</span>
              </TwoInk>
            </button>
          {/if}
        </p>
      </div>
      {#if doc.guide || total}
        <p class="facts num">
          <TwoInk text={doc.guide ? `Led by ${doc.guide.name}` : (total ?? '')} />
        </p>
      {/if}
    </div>
  </section>

  {#if doc.forYou || (doc.needs && !doc.stages.length)}
    <section id="why" class="why" data-part="why" aria-label="Who it is for" tabindex="-1">
      {#if doc.forYou}
        <p class="for" class:much={doc.forYou.say.length > 130} data-word="forYou">{doc.forYou.say}</p>
        {#if doc.forYou.more}<p class="more-of" data-word="forYou">{doc.forYou.more}</p>{/if}
      {/if}
      {#if !doc.stages.length}{@render needed()}{/if}
    </section>
  {/if}

  {#if doc.stages.length}
    <section id="whole" class="whole" class:many data-part="whole" aria-labelledby="wt" tabindex="-1">
      <h2 id="wt" class="num"><TwoInk text={total ?? ''} /></h2>
      <ol style:--n={doc.stages.length}>
        {#each doc.stages as stage, i (i)}
          <li data-open={opennessOf(stage, walls[i] ?? 'over').toFixed(2)}>
            <a class="press" href="#stage-{i + 1}">
              <span class="an">{stage.name}</span>
              {#if stage.gloss}<span class="ag">{stage.gloss}</span>{/if}
              {#if holds(stage)}<span class="am num">{holds(stage)}</span>{/if}
            </a>
          </li>
        {/each}
      </ol>
      <div class="foot">
        <p class="pace">{pace(doc)}</p>
        {@render needed()}
      </div>
    </section>
  {/if}

  {#each doc.stages as stage, i (i)}
    {@render stageOf(stage, walls[i] ?? 'over')}
    {#if i === deepest}{@render guideOf()}{/if}
  {:else}
    {@render guideOf()}
  {/each}

  {#snippet guideOf()}
    {#if doc.guide}
      <section id="guide" class="guide" data-part="guide" aria-labelledby="gn" tabindex="-1">
        <i class="open" data-open="guide" data-pic={guideImage}></i>
        {#if guideImage}
          <!-- What is painted behind the wall, for a screen reader, and for everybody until it is painted. -->
          <img class="portrait" src={guideImage} alt={doc.guide.name} crossorigin="anonymous" />
        {/if}
        {#if doc.guide.words}<blockquote><p data-word="guide.words">{doc.guide.words}</p></blockquote>{:else}<span></span>{/if}
        <div class="by">
          <h2 id="gn" data-word="guide.name">{doc.guide.name}</h2>
          <p><Leads role={doc.guide.role} /></p>
        </div>
      </section>
    {/if}
  {/snippet}

  {#if doc.after.length}
    <section id="after" class="after" data-part="after" aria-label="What will be different" tabindex="-1">
      {#if late === 'after'}{@render lifting()}{/if}
      <ul class:much={doc.after.map(({ text }) => text).join('').length > 170}>
        {#each doc.after as { text, at }, i (i)}<li data-word="after.{at}">{text}</li>{/each}
      </ul>
    </section>
  {/if}

  <section id="price" class="price" data-part="price" aria-labelledby="pt" tabindex="-1">
    {#if late === 'price'}{@render lifting()}{/if}
    <div class="again">
      <BigWords id="pt" text={doc.title} {track} />
      <div class="under">
        <div>
          {#if doc.line}<p class="line">{doc.line}</p>{/if}
          {#if total}<p class="facts num">{total}</p>{/if}
        </div>
        <div class="door">
          {#if ways}
            <a class="press go" href="#ways">
              {ways.length > 1 ? `See the ${plural(ways.length, 'way')} to join` : 'See how to join'}
            </a>
          {:else if act}<a class="press go" href="#ways">{act.label}</a>{/if}
        </div>
      </div>
    </div>
    <div id="ways" class="ground" tabindex="-1">
      {#if ways && way}
        <form class="deal" method="get" action={links.checkout}>
          <p class="cost num" aria-live="polite">
            <b class="dp-fit" style:--em={letterWidth(way.price, track).toFixed(3)}>{way.price}</b>
            <span>{way.per}</span>
          </p>
          {@render cover()}
          {#if ways.length > 1}
            <fieldset class="ways">
              <legend>Choose how to join</legend>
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
            <!-- One way in: its price stands above, and what it brings beside it. -->
            <input type="hidden" name={OFFER_PARAM} value={way.pathId} />
            {#if way.own}<p class="ways wn">{way.name}</p>{/if}
          {/if}
          <div class="pay">
            <button class="go" type="submit">{way.button}</button>
            <p class="stripe">{STRIPE}</p>
          </div>
          <div class="then">
            <h3>What happens next</h3>
            <ol>
              {#each afterPaying(doc, way.id) as step (step)}<li>{step}</li>{/each}
            </ol>
          </div>
          {#if doubt}
            <div class="unsure">
              <h3>If you’re not sure</h3>
              <p>{doubt}</p>
            </div>
          {/if}
        </form>
      {:else if stands}
        <div class="mine">
          <h3>{stands.head}</h3>
          {#if stands.text}<p>{stands.text}</p>{/if}
          {#if act}<a class="go" href={links.checkout}>{act.label}</a>{/if}
          {@render cover()}
        </div>
      {/if}
    </div>
  </section>

  {#snippet cover()}
    {#if doc.cover}
      <figure class="cover">
        <Cover cover={doc.cover} title={doc.title} sizes="(max-width: 760px) 100vw, 40vw" />
      </figure>
    {/if}
  {/snippet}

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

  {#if doc.faq.length}
    <section id="faq" class="faq" data-part="faq" aria-labelledby="ft" tabindex="-1">
      <h2 id="ft">Questions</h2>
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
    <p><a href={links.portals}>See the other portals</a></p>
    <p><a href="#start">Back to the beginning</a></p>
  </footer>

  <!-- The small thing that stays: where you are, and the way to the price. One stage and nothing to buy is neither. -->
  {#if doc.stages.length > 1 || (doc.stages.length && act)}
    {@const n = doc.stages.length}
    <nav class="bar away" aria-label="Where you are">
      {#if n <= MARKS.wide}
        <ol class:roomy={n > MARKS.phone}>
          {#each doc.stages as stage, i (i)}
            <li>
              <a href="#stage-{i + 1}" aria-current={i === at ? 'step' : undefined} aria-label={stage.name}>
                <i style:--open={opennessOf(stage, walls[i] ?? 'over').toFixed(2)}></i>
              </a>
            </li>
          {/each}
        </ol>
      {/if}
      {#if n > MARKS.phone}
        <a class={['count', 'num', n <= MARKS.wide && 'narrow']} href="#whole">
          {at < 0 ? plural(n, 'stage') : `${at + 1} of ${n}`}
        </a>
      {/if}
      {#if act}
        <a class="way" href="#ways">
          {ways ? `${ways.length > 1 ? 'From ' : ''}${ways[0].short}` : act.label}
        </a>
      {/if}
    </nav>
  {/if}
</div>
