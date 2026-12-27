<!--
  @component Light: "One light", a portal's sales page

  You start in the day. The dark comes up from the far corner, you go down
  through it, and on its other side it is morning: one light, all the way, and
  the way in stands in it. What you do in each stage is said large, and the
  last word of it holds a small warmth that is yours. By day it can hardly be
  seen. Nothing is added to it later: only the light around it goes.

  The words are here, whole, from the server: with no script the page still
  goes from day to dark to morning, one part under another, and the way in is
  a form. `light.ts` then moves the light as the page is read. A portal with
  no stages has nothing to go down through: its words stay in the day.

  `data-own` is where the warmth can lie, `data-src` a photograph that the
  light falls on, `data-part` a part of the page.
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
  import { hex } from '../colour';
  import Cover from '../Cover.svelte';
  import { keepDrawn } from '../keep-drawn.svelte';
  import Leads from '../Leads.svelte';
  import { priceWidth, wordsOf } from '../letters';
  import Lines from '../Lines.svelte';
  import { type DrawnPageProps, OFFER_PARAM } from '../props';
  import { wayIn } from '../way-in.svelte';
  import { lightColours } from './colours';
  import { startLight } from './light';
  import {
    APART,
    deepestOf,
    linesOf,
    MANY,
    midRoom,
    PER,
    ROOMS,
    type Rooms,
    rowOf,
    tellStages,
    turnOf,
  } from './words';

  const { doc, brand, signedIn, links, guideImage, film }: DrawnPageProps = $props();

  /** A stage with more practices than this, and one, folds the rest away. */
  const FEW = 6;

  const colours = $derived(lightColours(brand));
  const track = $derived(brand.head.track);
  const n = $derived(doc.stages.length);
  const told = $derived(tellStages(doc.stages));
  const deepest = $derived(deepestOf(doc.stages));
  const act = $derived(action(doc));
  const stands = $derived(standing(doc));
  const total = $derived(sum(doc));
  const doubt = $derived(unsure(doc));
  const ways = $derived(doc.offer.state === 'open' ? doc.offer.ways : null);

  const choice = wayIn(() => ways);
  const way = $derived(choice.way);

  /** The part of the page that is being read, and what it is called. */
  let here = $state('');
  const at = $derived(doc.stages.findIndex((_, i) => here === `stage-${i + 1}`));
  const place = $derived.by(() => {
    if (at >= 0) return doc.stages[at].name;
    if (here === 'after') return doc.stages[n - 1]?.name;
    if (here === 'guide') return doc.guide?.name;
    return { price: 'The price', voices: 'What people said', faq: 'Questions' }[here];
  });
  const brief = $derived.by(() => {
    if (at >= 0) return `${at + 1} of ${n}`;
    return here === 'after' ? `${n} of ${n}` : 'Stages';
  });

  let root: HTMLElement | undefined = $state();
  keepDrawn({
    root: () => (n ? root : null),
    start(on) {
      return startLight(on, {
        colours,
        many: () => n > MANY,
        at: (part) => {
          here = part;
        },
      });
    },
    news: () => [doc, guideImage, way],
  });
</script>

{#snippet large(word: string, text: string, room: Rooms, kind = '', own = true)}
  <p class={['big lit', kind]} data-own={own ? '' : undefined}>
    <Lines set={linesOf(text, track, room)} last {word} />
  </p>
{/snippet}

<!-- What you do there is the large thing, and the stage's name is its title. With nothing written, the name takes its place. -->
{#snippet said({ i, name, gloss }: DocStage, room: Rooms, kind = '')}
  {#if gloss}
    <h2 class="nm" id="n{i + 1}">
      {#if n > 1}<span class="vh">Stage {i + 1} of {n}: </span>{/if}<span data-word="stages.{i}.name">{name}</span>
    </h2>
    {@render large(`stages.${i}.gloss`, gloss, room, kind)}
  {:else}
    <h2 class={['big lit', kind]} id="n{i + 1}" data-own>
      {#if n > 1}<span class="vh">Stage {i + 1} of {n}: </span>{/if}<Lines
        set={linesOf(name, track, room)}
        last
        word="stages.{i}.name"
      />
    </h2>
  {/if}
{/snippet}

{#snippet practice(one: DocPractice, mine: boolean)}
  {@const words = wordsOf(one.title)}
  <li>
    {#if mine}
      <h3 data-own>{words.slice(0, -1).join(' ')} <span class="own">{words[words.length - 1]}</span></h3>
    {:else}<h3>{one.title}</h3>{/if}
    <p class="kind num">{kindOf(one)}</p>
  </li>
{/snippet}

<!-- mine: in the dark these hold the warmth too, so it is never gone. -->
{#snippet practices({ practices: all }: DocStage, mine = false)}
  {@const shown = all.length > FEW + 1 ? FEW : all.length}
  {@const rest = all.slice(shown)}
  {#if all.length}
    <div class="does">
      <ol class="prs">
        {#each all.slice(0, shown) as one, k (k)}{@render practice(one, mine)}{/each}
      </ol>
      {#if rest.length}
        <details class="more">
          <summary><span>The other {word(rest.length)}</span></summary>
          <ol class="prs">
            {#each rest as one, k (k)}{@render practice(one, mine)}{/each}
          </ol>
        </details>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet about(i: number, text: string | null)}
  {#if text}<p class="about" data-word="stages.{i}.about">{text}</p>{/if}
{/snippet}

{#snippet pic(src: string | null)}
  {#if src}<div class="pic" data-src={src} aria-hidden="true"></div>{/if}
{/snippet}

{#snippet stageOf(stage: DocStage)}
  {@const { kind, t } = told[stage.i]}
  {@const id = stage.i + 1}
  <section
    id="stage-{id}"
    class={['stage', kind === 'dawn' ? 'back' : kind, kind === 'low' && !stage.i && 'soon']}
    style:--t={t.toFixed(3)}
    data-part="stage-{id}"
    aria-labelledby="n{id}"
    tabindex="-1"
  >
    {#if kind === 'low'}
      <div class="lone">
        {@render pic(stage.image)}
        <div class="in_">{@render said(stage, ROOMS.low)}</div>
      </div>
      <div class="in">
        {@render about(stage.i, stage.about)}
        {@render practices(stage, true)}
      </div>
    {:else if kind === 'dawn'}
      {@const turn = turnOf(stage.about)}
      <div class={['rise', !turn.sky && 'none']}>
        <div class="hold">
          {@render pic(stage.image)}
          <div class="beat" data-beat="0">{@render said(stage, ROOMS.dawn)}</div>
          {#if turn.dark}
            <div class="beat dark" data-beat="1">{@render large(`stages.${stage.i}.about`, turn.dark, ROOMS.dark, '', false)}</div>
          {/if}
        </div>
        <div class="sky">{#if turn.sky}{@render large(`stages.${stage.i}.about`, turn.sky, ROOMS.sky, 'ink')}{/if}</div>
      </div>
      <div class="in">
        {@render about(stage.i, turn.rest)}
        {@render practices(stage)}
      </div>
    {:else if kind === 'first'}
      {@render pic(stage.image)}
      <div class="near">{@render said(stage, ROOMS.first, 'ink')}</div>
      <div class="in">
        {@render about(stage.i, stage.about)}
        {@render practices(stage)}
      </div>
    {:else}
      {@render pic(stage.image)}
      <div class="in">
        {@render said(stage, midRoom(t))}
        {@render about(stage.i, stage.about)}
      </div>
      {@render practices(stage)}
    {/if}
  </section>
{/snippet}

{#snippet needed()}
  {#if doc.needs}<p class="needs">Have ready: <span data-word="needs">{doc.needs}</span></p>{/if}
{/snippet}

{#snippet go()}
  {#if act}<a class="go" href="#price">{act.label}</a>{/if}
{/snippet}

<div
  bind:this={root}
  class={['dp-light', !n && 'bare', n > MANY && 'lots']}
  data-here={here || 'start'}
  style:--ink={brand.ink}
  style:--words={brand.words}
  style:--paper={brand.paper}
  style:--dark={hex(colours.dark)}
  style:--pale={hex(colours.pale)}
  style:--warm={hex(colours.warm)}
  style:--say={hex(colours.say)}
  style:--quiet={hex(colours.quiet)}
  style:--own={hex(colours.own)}
  style:--bright={hex(colours.high)}
  style:--dusk={hex(colours.dusk[3])}
  style:--late={hex(colours.dusk[1])}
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

  <section id="start" class="open" data-part="start" aria-labelledby="title" tabindex="-1">
    <nav class="top" aria-label={doc.org}>
      <a href={links.home}>{doc.org}</a>
      {#if signedIn}<a href={links.you}>You</a>{:else}<a href={links.signIn}>Sign in</a>{/if}
    </nav>
    <div class="head">
      <h1 id="title" class="big lit ink" data-own><Lines set={linesOf(doc.title, track, ROOMS.open)} last /></h1>
      {#if doc.line}<p class="line" data-word="line">{doc.line}</p>{/if}
      {#if doc.guide}<p class="led">Led by {doc.guide.name}</p>{/if}
    </div>
    <div class="act">
      {@render go()}
      {#if stands}<p class="yet">{stands.head}</p>{/if}
      {#if act?.second || doc.film}
        <div class="also">
          {#if act?.second}<p class="num">{act.second}</p>{/if}
          {#if doc.film}
            <button class="play" type="button" data-wait={film ? undefined : ''} onclick={film?.play}>
              <i aria-hidden="true"></i><span>{film?.label ?? 'Watch the film'}</span>
            </button>
          {/if}
        </div>
      {/if}
    </div>
  </section>

  {#if doc.forYou || (doc.needs && !n)}
    <section id="why" class="why" data-part="why" aria-label="Who it is for" tabindex="-1">
      {#if doc.forYou}
        {@render large('forYou', doc.forYou.say, ROOMS.why, 'ink')}
        {#if doc.forYou.more}<p class="more-of" data-word="forYou">{doc.forYou.more}</p>{/if}
      {/if}
      {#if !n}{@render needed()}{/if}
    </section>
  {/if}

  {#if n}
    <!-- The whole way at once: the day, the dark, the morning. The deepest stage stands in the dark, and the light's two edges pass between the rows. -->
    <section id="whole" class="plan" data-part="whole" aria-labelledby="wt" tabindex="-1">
      <div class="tell">
        <h2 id="wt" class="num">{total}.</h2>
        {@render needed()}
      </div>
      <ol style:--rows={n}>
        {#each doc.stages as stage, i (i)}
          {@const says = wordsOf(stage.gloss ?? stage.name)}
          {@const { x, z } = rowOf(says.join(' '), i, deepest, n)}
          {@const held = holds(stage)}
          <li
            class={[i === deepest && 'deep', i > deepest && 'up']}
            style:--x={x.toFixed(3)}
            style:--z={z.toFixed(3)}
          >
            <a href="#stage-{i + 1}">
              <span class={['do', i === deepest && 'lit']} data-own={i === deepest ? '' : undefined}>
                {says.slice(0, -1).join(' ')} <span class="own">{says[says.length - 1]}</span>
              </span>
              {#if stage.gloss || held}
                <span class="count num">
                  {#if stage.gloss}<b>{stage.name}</b>{held ? `, ${held.toLowerCase()}` : ''}{:else}{held}{/if}
                </span>
              {/if}
            </a>
          </li>
        {/each}
      </ol>
    </section>
  {/if}

  {#each doc.stages as stage, i (i)}
    {@render stageOf(stage)}
    {#if i === deepest}{@render guideOf()}{/if}
  {/each}
  {#if !n}{@render guideOf()}{/if}
  {#if n === 1}
    <!-- One stage, and it is the lowest: it gets light all the same. -->
    <div class="back" aria-hidden="true">
      <div class="rise none"><div class="hold"></div><div class="sky"></div></div>
    </div>
  {/if}

  {#if doc.after.length}
    <section id="after" class="came" data-part="after" aria-label="What will be different" tabindex="-1">
      {#each doc.after as { text, at }, i (i)}
        <p class="big lit all" data-own={i ? undefined : 'all'}><Lines set={linesOf(text, track, i ? ROOMS.next : ROOMS.came)} word="after.{at}" /></p>
      {/each}
    </section>
  {/if}

  <div class="day">
    <section
      id="price"
      class={['price', !ways && 'free', ways?.length === 1 && 'one']}
      data-part="price"
      aria-labelledby="pt"
      tabindex="-1"
    >
      <div class="cost">
        {#if ways && way}
          <h2 id="pt" class={total ? 'num' : 'vh'}>{total ? `${total}. ${pace(doc)}` : 'The price'}</h2>
          <form method="get" action={links.checkout}>
            <div>
              <p
                class="sum dp-fit num"
                data-own="all"
                aria-live="polite"
                style:--em={(priceWidth(way.price, way.per, track, PER) + APART).toFixed(3)}
              >
                {way.price} <span class="per">{way.per}</span>
              </p>
              <p class="keep">
                {#if ways.length > 1 || way.own}<span>{way.name}.</span>{/if}
                {way.keep}
              </p>
            </div>
            {#if ways.length > 1}
              <fieldset>
                <legend class="vh">How to join</legend>
                {#each ways as one (one.pathId)}
                  <label>
                    <input
                      type="radio"
                      name={OFFER_PARAM}
                      value={one.pathId}
                      bind:group={choice.id}
                    />
                    <span class="wn">{one.name}</span>
                    <span class="wp num">{one.price} {one.per}</span>
                  </label>
                {/each}
              </fieldset>
            {:else}
              <input type="hidden" name={OFFER_PARAM} value={way.pathId} />
            {/if}
            <div class="buy">
              <button class="go" type="submit">{way.button}</button>
              <p class="small">{STRIPE}</p>
            </div>
          </form>
        {:else if stands}
          <div class="got">
            {#if total}<p class="num">{total}.</p>{/if}
            <h2 id="pt" class="big lit all" data-own="all"><Lines set={linesOf(stands.head, track, ROOMS.got)} /></h2>
            {#if stands.text}<p class="keep">{stands.text}</p>{/if}
            {#if act}<p><a class="go" href={links.checkout}>{act.label}</a></p>{/if}
          </div>
        {/if}
      </div>
      {#if doc.cover || way}
        <div class={['next', !doc.cover && 'plain', !way && 'only']}>
          {#if doc.cover}
            <div class="cover">
              <Cover cover={doc.cover} title={doc.title} sizes="(max-width: 699px) 100vw, 46vw" />
            </div>
          {/if}
          {#if way}
            <div class="then">
              <div>
                <h3>When you have paid</h3>
                <ol>
                  {#each afterPaying(doc, way.id) as step (step)}<li>{step}</li>{/each}
                </ol>
              </div>
              {#if doubt}
                <div>
                  <h3>If you’re not sure</h3>
                  <p>{doubt}</p>
                </div>
              {/if}
            </div>
          {/if}
        </div>
      {/if}
    </section>

    {#if doc.voices.length}
      <section
        id="voices"
        class="voices"
        style:--v={Math.min(3, doc.voices.length)}
        data-part="voices"
        aria-label="What people said"
        tabindex="-1"
      >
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
        <div>
          {#each doc.faq as asked, i (i)}
            <details open={!i}>
              <summary><span data-word="faq.{asked.at}.question">{asked.q}</span></summary>
              <p data-word="faq.{asked.at}.answer">{asked.a}</p>
            </details>
          {/each}
        </div>
      </section>
    {/if}
  </div>

  <footer id="end" class="below" data-part="end">
    <p class="last">
      {@render go()}
      <a href="#start">Back to the beginning</a>
    </p>
    <div class="home">
      <p class="space"><a href={links.home}>{doc.org}</a></p>
      <p><a href={links.portals}>See the other portals</a></p>
    </div>
  </footer>

  <!-- Always in reach: where you are, and the way to the price. -->
  {#if n}
    <aside class="bar" data-off="" aria-label="Where you are, and the way to the price">
      <details class="where">
        <summary>
          <span class="vh">You are in </span>
          <span class="full">{place ?? 'All the stages'}</span>
          <span class="brief" aria-hidden="true">{brief}</span>
        </summary>
        <ol>
          {#each doc.stages as stage, i (i)}
            <li>
              <a href="#stage-{i + 1}" aria-current={i === at ? 'step' : undefined}>{stage.name}</a>
            </li>
          {/each}
          <li><a href="#price">{ways ? 'The price' : 'Joining'}</a></li>
        </ol>
      </details>
      {@render go()}
    </aside>
  {/if}
</div>

{#snippet guideOf()}
  {#if doc.guide}
    <section id="guide" class="guide" data-part="guide" aria-label="Who leads this" tabindex="-1">
      {#if guideImage}
        <!-- What the light falls on, for a screen reader, and for everybody until it does. -->
        <img class="pic" src={guideImage} alt={doc.guide.name} data-src={guideImage} crossorigin="anonymous" />
      {/if}
      <div class="in">
        {#if doc.guide.words}<blockquote>{@render large('guide.words', doc.guide.words, ROOMS.guide)}</blockquote>{/if}
        <p class="by">
          <b data-word="guide.name">{doc.guide.name}</b>
          <span><Leads role={doc.guide.role} /></span>
        </p>
      </div>
    </section>
  {/if}
{/snippet}
