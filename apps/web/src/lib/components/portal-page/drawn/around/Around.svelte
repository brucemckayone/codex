<!--
  @component Around: "It grows around you", a portal's sales page

  One pale ground, seen from above, and what stands round you on it. Every
  stage lays one more layer round you and none ever leaves; the light goes as
  they rise, until the last stage brings it back. At the price they are all
  still there.

  The words are here, whole, from the server: with no script the page reads
  from the title to the price, one part under another, and the way in is a
  form. `around.ts` then holds the page still (`[data-held]`) and shows one
  stop at a time as it is scrolled. A portal with no stages has nothing to lay
  round anybody: its words stay on the paper.

  A stop is one thing the page says while everything holds still: `data-stop`
  is its kind (`scenes.ts`), `data-stage` the stage it is about, `data-pic` the
  photograph that lies there. Its words are in `.in`, and a step is cut in the
  ground at the top of every `.row`.
-->
<script lang="ts">
  import {
    action,
    afterPaying,
    cap,
    holds,
    kindOf,
    pace,
    plural,
    standing,
    STRIPE,
    sum,
    unsure,
  } from '$lib/portals/sales/facts';
  import type { DocPractice, DocStage } from '$lib/portals/sales/document';
  import { lowestOf } from '../arc';
  import { hex } from '../colour';
  import Cover from '../Cover.svelte';
  import { keepDrawn } from '../keep-drawn.svelte';
  import Leads from '../Leads.svelte';
  import { priceWidth } from '../letters';
  import Lines from '../Lines.svelte';
  import { type DrawnPageProps, OFFER_PARAM } from '../props';
  import { wayIn } from '../way-in.svelte';
  import { startAround } from './around';
  import { aroundColours } from './colours';
  import { bigOf, everyStage, showMore } from './words';

  const { doc, brand, signedIn, links, guideImage, film }: DrawnPageProps = $props();

  /** A stage with more practices than MANY shows FEW, and folds the rest away. */
  const FEW = 4;
  const MANY = 6;
  /** What is said in the dark is smaller when there is more of it. */
  const SHORT = 60;

  const colours = $derived(aroundColours(brand));
  const track = $derived(brand.head.track);
  const n = $derived(doc.stages.length);
  /** What is done in the deepest stage is said alone, where the page is stillest. */
  const low = $derived.by(() => {
    const at = lowestOf(doc.stages);
    return n > 1 && doc.stages[at]?.gloss ? at : -1;
  });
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

  let root: HTMLElement | undefined = $state();
  keepDrawn({
    root: () => (n ? root : null),
    start(on) {
      return startAround(on, {
        colours,
        stages: () => doc.stages,
        at: (part) => {
          here = part;
        },
      });
    },
    // What happens after paying is said for the way chosen.
    news: () => [doc, guideImage, way],
  });
</script>

{#snippet bigHead(id: string, text: string, before: string | null, word?: string)}
  {@const set = bigOf(text, track)}
  <h2 {id} class={['big', set.long && 'long']}>
    {#if before}<span class="vh">{before} </span>{/if}<Lines {set} {word} />
  </h2>
{/snippet}

{#snippet practice(one: DocPractice)}
  <li class="row">
    <h3>{one.title}</h3>
    <p class="kind num">{kindOf(one)}</p>
  </li>
{/snippet}

{#snippet work({ i, about, practices }: DocStage)}
  {@const shown = practices.length > MANY ? FEW : practices.length}
  {@const rest = practices.slice(shown)}
  {#if about || practices.length}
    <div class="stop work" data-stop="work" data-stage={i} data-part="stage-{i + 1}">
      <div class="in">
        {#if about}<p class="about" data-word="stages.{i}.about">{about}</p>{/if}
        {#if practices.length}
          <ol class="rows">
            {#each practices.slice(0, shown) as one, k (k)}{@render practice(one)}{/each}
          </ol>
        {/if}
        {#if rest.length}
          <details class="more">
            <summary><span>{showMore(rest.length)}</span><span>Show fewer</span></summary>
            <ol class="rows">
              {#each rest as one, k (k)}{@render practice(one)}{/each}
            </ol>
          </details>
        {/if}
      </div>
    </div>
  {/if}
{/snippet}

<div
  bind:this={root}
  class={['dp-around', !n && 'bare']}
  data-here={here || 'start'}
  style:--ink={brand.ink}
  style:--words={brand.words}
  style:--paper={brand.paper}
  style:--night={hex(colours.night)}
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
  <div class="hold">
    <nav class="top" aria-label={doc.org}>
      <a href={links.home}>{doc.org}</a>
      {#if signedIn}<a href={links.you}>You</a>{:else}<a href={links.signIn}>Sign in</a>{/if}
    </nav>

    <section
      id="start"
      class="stop start"
      data-stop="start"
      data-part="start"
      aria-labelledby="title"
      tabindex="-1"
    >
      <div class="in">
        <h1 id="title" class="big"><Lines set={bigOf(doc.title, track, true)} /></h1>
        {#if doc.line}<p class="line" data-word="line">{doc.line}</p>{/if}
        {#if act}
          <p class="do">
            <a class="go" href="#price">{act.label}</a>
            {#if act.second}<span class="num">{act.second}</span>{/if}
          </p>
        {:else if stands}<p class="do">{stands.head}</p>{/if}
        {#if doc.film || total || doc.guide}
          <div class="also">
            {#if doc.film}
              <button class="play" type="button" data-wait={film ? undefined : ''} onclick={film?.play}>
                <i aria-hidden="true"></i><span>{film?.label ?? 'Watch the film'}</span>
              </button>
            {/if}
            {#if total}<p class="facts num">{total}</p>{/if}
            {#if doc.guide}<p class="led">Led by {doc.guide.name}</p>{/if}
          </div>
        {/if}
      </div>
    </section>

    {#if n || doc.forYou || doc.needs}
      <section
        id="whole"
        class="stop plan"
        data-stop="plan"
        data-part="whole"
        aria-labelledby="wt"
        tabindex="-1"
      >
        <div class="in">
          {#if doc.forYou}
            <p class="say" data-word="forYou">{doc.forYou.say}</p>
            {#if doc.forYou.more}<p class="more-of" data-word="forYou">{doc.forYou.more}</p>{/if}
          {/if}
          {#if doc.needs}
            <p class="needs"><b>What to have ready.</b> <span data-word="needs">{doc.needs}</span></p>
          {/if}
          <h2 id="wt" class={doc.forYou || doc.needs ? 'vh' : 'say'}>
            {n ? everyStage(n) : doc.forYou ? 'Who it is for' : 'Before you begin'}
          </h2>
          {#if n}
            <ol class={['rows', n > MANY && 'many']}>
              {#each doc.stages as stage, i (i)}
                <li class="row">
                  <a href="#stage-{i + 1}">
                    <span class="rn">{stage.name}</span>
                    {#if holds(stage)}<span class="rc num">{holds(stage)}</span>{/if}
                  </a>
                </li>
              {/each}
            </ol>
          {/if}
        </div>
      </section>
    {/if}

    {#each doc.stages as stage, i (i)}
      <section class="stage" aria-labelledby="n{i + 1}">
        <div
          id="stage-{i + 1}"
          class="stop name"
          data-stop="name"
          data-stage={i}
          data-pic={stage.image}
          data-part="stage-{i + 1}"
          tabindex="-1"
        >
          <div class="in">
            {@render bigHead(`n${i + 1}`, stage.name, n > 1 ? `Stage ${i + 1} of ${n}:` : null, `stages.${i}.name`)}
            {#if stage.gloss && i !== low}<p class="gloss" data-word="stages.{i}.gloss">{stage.gloss}</p>{/if}
            {#if holds(stage)}<p class="count num">{holds(stage)}</p>{/if}
          </div>
        </div>
        {@render work(stage)}
        {#if stage.gloss && i === low}
          <div class="stop low" data-stop="low" data-stage={i} data-part="stage-{i + 1}">
            <div class="in">
              <p class={['still', stage.gloss.length > SHORT && 'lots']} data-word="stages.{i}.gloss">{stage.gloss}</p>
            </div>
          </div>
        {/if}
      </section>
    {/each}

    {#if doc.after.length}
      <section
        id="after"
        class="stop after"
        data-stop="after"
        data-part="after"
        aria-labelledby="at"
        tabindex="-1"
      >
        <div class="in">
          <h2 id="at" class="small">Afterwards</h2>
          {#each doc.after as { text, at }, i (i)}<p class="say" data-word="after.{at}">{text}</p>{/each}
        </div>
      </section>
    {/if}

    {#if doc.guide}
      <section
        id="guide"
        class="stop guide"
        data-stop="guide"
        data-pic={guideImage}
        data-part="guide"
        aria-labelledby="gt"
        tabindex="-1"
      >
        {#if guideImage}
          <!-- What lies on the ground beside the words, for a screen reader, and for everybody until it is drawn. -->
          <img class="portrait" src={guideImage} alt={doc.guide.name} crossorigin="anonymous" />
        {/if}
        <div class="in">
          {#if doc.guide.words}<blockquote class="say" data-word="guide.words">{doc.guide.words}</blockquote>{/if}
          <h2 id="gt" data-word="guide.name">{doc.guide.name}</h2>
          <p class="by"><Leads role={doc.guide.role} /></p>
        </div>
      </section>
    {/if}

    {#if doc.voices.length}
      <section
        id="voices"
        class="stop voices"
        data-stop="voices"
        data-part="voices"
        aria-labelledby="vt"
        tabindex="-1"
      >
        <div class="in">
          <h2 id="vt" class="small">What people said</h2>
          {#each doc.voices as voice, i (i)}
            <figure>
              <blockquote class="say" data-word="voices.{voice.at}.text">{voice.text}</blockquote>
              {#if voice.by}<figcaption data-word="voices.{voice.at}.by">{voice.by}</figcaption>{/if}
            </figure>
          {/each}
        </div>
      </section>
    {/if}

    <section
      id="price"
      class={['stop', 'price', !ways && 'shut', !doc.cover && 'plain']}
      data-stop="price"
      data-part="price"
      aria-labelledby="pt"
      tabindex="-1"
    >
      <div class="in">
        {#if ways && way}
          <div class="what">
            <h2 id="pt" class={total ? 'num' : 'vh'}>{total ? `${total}.` : 'The price'}</h2>
            {#if total}<p class="pace">{pace(doc)}</p>{/if}
          </div>
        {:else if stands}
          {@render bigHead('pt', stands.head, null)}
          {#if stands.text}<p class="gloss">{stands.text}</p>{/if}
        {/if}
        {#if doc.cover}
          <div class="cover">
            <Cover cover={doc.cover} title={doc.title} sizes="(max-aspect-ratio: 4/5) 8rem, 27vw" />
          </div>
        {/if}
        {#if ways && way}
          <form class="pay" method="get" action={links.checkout} data-way={way.id}>
            {#if ways.length > 1}
              <fieldset class="rows">
                <legend class="vh">How to join</legend>
                {#each ways as one (one.pathId)}
                  <label class="row">
                    <input
                      type="radio"
                      name={OFFER_PARAM}
                      value={one.pathId}
                      bind:group={choice.id}
                    />
                    <span class="rn">{one.name}</span>
                    <span class="rc num"><b>{one.price}</b> {one.per}</span>
                    <span class="keep">{one.keep}</span>
                  </label>
                {/each}
              </fieldset>
            {:else}
              <input type="hidden" name={OFFER_PARAM} value={way.pathId} />
              <div class="row only">
                {#if way.own}<p class="own">{way.name}</p>{/if}
                <p
                  class="sumup dp-fit num"
                  aria-live="polite"
                  style:--em={priceWidth(way.price, way.per, track).toFixed(3)}
                >
                  {way.price} <span class="per">{way.per}</span>
                </p>
                <p class="keep">{way.keep}</p>
              </div>
            {/if}
            <div class="pays">
              <button class="go" type="submit">{way.button}</button>
              <p class="small">{STRIPE}</p>
            </div>
          </form>
        {:else if act}
          <p class="do"><a class="go" href={links.checkout}>{act.label}</a></p>
        {/if}
      </div>
    </section>

    {#if ways && way}
      <section
        id="paid"
        class="stop paid"
        data-stop="paid"
        data-part="price"
        aria-labelledby="dt"
        tabindex="-1"
      >
        <div class="in">
          <div>
            <h2 id="dt">When you have paid</h2>
            <ol class="next">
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
      </section>
    {/if}

    {#if doc.faq.length}
      <section
        id="faq"
        class="stop faq"
        data-stop="faq"
        data-part="faq"
        aria-labelledby="ft"
        tabindex="-1"
      >
        <div class="in">
          <h2 id="ft" class="small">Questions</h2>
          <div class="rows">
            {#each doc.faq as asked, i (i)}
              <div class="row">
                <h3 data-word="faq.{asked.at}.question">{asked.q}</h3>
                <p data-word="faq.{asked.at}.answer">{asked.a}</p>
              </div>
            {/each}
          </div>
        </div>
      </section>
    {/if}

    <footer id="end" class="stop end" data-stop="end" data-part="end">
      <div class="in">
        <p class="big org"><a href={links.home}><Lines set={bigOf(doc.org, track)} /></a></p>
        <p class="links">
          <a href={links.portals}>See the other portals</a>
          <a href="#start">Back to the beginning</a>
        </p>
      </div>
    </footer>

    <!-- One small thing on its own ground, so no edge ever runs through it. It is there only while the page is held. -->
    {#if n}
      <aside class={['bar', n > MANY && 'many']} aria-label="Where you are, and the way to the price">
        <nav aria-label="Stages">
          <ol>
            {#each doc.stages as stage, i (i)}
              <li>
                <a href="#stage-{i + 1}" aria-current={i === at ? 'step' : undefined}>
                  <span class="vh">{stage.name}</span>
                </a>
              </li>
            {/each}
          </ol>
        </nav>
        <a
          class="here"
          href="#whole"
          data-none={at < 0 ? '' : undefined}
          style:--stages={n}
          style:--at={Math.max(0, at)}
        >
          <span>{at < 0 ? cap(plural(n, 'stage')) : doc.stages[at].name}</span>
        </a>
        {#if act}<a class="go" href="#price">{act.brief}</a>{/if}
      </aside>
    {/if}
  </div>
</div>
