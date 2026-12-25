<!--
  @component The last step into a portal, drawn. Its sales page has the ways in
  and leads here with the one they chose, so this is no second shop window: the
  portal's drawing, the way they chose, large, the others quiet under it, and
  one button. The ways are said in the sales page's own words (`waysOf`), so a
  way is never called two things.

  Which way is chosen and what is sent is `$lib/checkout/portal-ways`, as in
  every space. It is a form and works with no script: so the way that stands
  large is the one that is marked (`:checked`, `styles/checkout.css`), and the
  button never says a price, which only a script could keep true.
-->
<script module lang="ts">
  import sheet from '../styles/checkout.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { heldLine } from '$lib/checkout/held';
  import { portalWays } from '$lib/checkout/portal-ways.svelte';
  import type { CourseDisputeHold } from '$lib/journeys/types';
  import type { JourneyCourseView } from '$lib/page-builder';
  import type { OfferPath } from '$lib/page-builder/offer-paths';
  import { waysOf } from '$lib/portals/sales/document';
  import { supportMailto } from '$lib/utils/support-mailto';
  import * as m from '$paraglide/messages';
  import Engraving from '../parts/Engraving.svelte';
  import { holdsWords } from '../say';

  interface Props {
    data: {
      course: JourneyCourseView;
      offers: OfferPath[];
      preselectedOfferId: string;
      /** The creator's own word about the price. */
      priceNote?: string;
      testimonial: { quote: string; authorName: string; authorContext?: string | null } | null;
      enrolled: boolean;
      signedIn: boolean;
      disputeHold: CourseDisputeHold | null;
    };
    journeySlug: string;
  }

  const { data, journeySlug }: Props = $props();

  const course = $derived(data.course);
  const ways = portalWays(() => data);
  const said = $derived(waysOf(data.offers, course));
  const holds = $derived(course.practiceCount > 0 ? holdsWords(course.practiceCount, course.stageCount) : null);

  let lost = $state(false);
  const drawing = $derived(!lost && !!(course.coverEngraving || course.coverImageUrl));
</script>

<svelte:head>
  <title>{m.drawn_co_tab({ title: course.title })}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

{#snippet way(one: ReturnType<typeof waysOf>[number])}
  <span class="co-w__n">{one.name}</span>
  <span class="co-w__p"><b>{one.price}</b> {one.per}</span>
  <!-- How it ends stands with the price, and not at the foot. -->
  <span class="co-w__k"><span>{one.keep}</span></span>
{/snippet}

<div class="dr-page dr-wrap co" class:co--art={drawing}>
  <header class="dr-top">
    <a class="co-back ink-under" href={ways.salesHref}>{m.drawn_co_back({ title: course.title })}</a>
    <h1 tabindex="-1">{course.title}</h1>
    {#if holds}<p class="co-holds">{holds}</p>{/if}
  </header>

  {#if drawing}
    <div class="co-art" data-travels="drawing:portal/{course.id}">
      <Engraving engraving={course.coverEngraving} cover={course.coverImageUrl} eager sizes="(min-width: 64rem) 36rem, 92vw" onlost={() => (lost = true)} />
    </div>
  {/if}

  <div class="co-go">
    {#if data.disputeHold}
      <!-- They paid already, and that payment is being looked into: no way in. -->
      <div class="co-say" role="status">
        <h2>{m.access_paused_dispute_title()}</h2>
        <p>{heldLine(data.disputeHold)}</p>
        <a class="dr-btn" href={supportMailto('Access issue')}>{m.access_contact_support()}</a>
      </div>
    {:else if data.enrolled}
      <div class="co-say">
        <h2>{m.drawn_co_have()}</h2>
        <a class="dr-btn" href={ways.insideHref}>{m.drawn_portal_open()}</a>
      </div>
    {:else if said.length === 0}
      <div class="co-say">
        <h2>{m.drawn_co_closed()}</h2>
        <a class="dr-btn" href={ways.salesHref}>{m.drawn_co_see()}</a>
      </div>
    {:else}
      <form class="co-form" {...ways.attrs}>
        <input type="hidden" name="journeySlug" value={journeySlug} />
        <!-- There from the start, so a line that comes is read out. -->
        <p class="co-gone" role="status">{#if ways.gone}{m.checkout_way_gone()}{/if}</p>
        {#if said.length > 1}
          <fieldset class="co-ws">
            <legend class="hid">{m.drawn_co_how({ title: course.title })}</legend>
            {#each said as one (one.pathId)}
              <label class="co-w">
                <input
                  type="radio"
                  name="offerId"
                  value={one.pathId}
                  checked={ways.chosen?.id === one.pathId}
                  onchange={() => ways.choose(one.pathId)}
                />
                <i aria-hidden="true"></i>
                {@render way(one)}
              </label>
            {/each}
          </fieldset>
        {:else}
          {#each said as one (one.pathId)}
            <div class="co-ws co-w co-w--only">
              <input type="hidden" name="offerId" value={one.pathId} />
              {@render way(one)}
            </div>
          {/each}
        {/if}

        {#if ways.problem}<p class="co-err" role="alert">{ways.problem}</p>{/if}
        <!-- Said to be off while it waits, never `disabled`: that would drop the focus. A second press asks for nothing. -->
        <button
          class="dr-btn"
          type="submit"
          aria-disabled={ways.sending}
          onclick={(event) => ways.sending && event.preventDefault()}
        >
          {ways.sending ? m.drawn_co_going() : data.signedIn ? m.drawn_co_pay() : m.drawn_co_sign_in()}
        </button>
        <div class="co-know">
          <p>{m.drawn_co_all()}{#if data.priceNote}{' '}{data.priceNote}{/if}</p>
          <p>{m.drawn_co_next()}</p>
        </div>
      </form>
    {/if}
  </div>

  {#each data.testimonial ? [data.testimonial] : [] as { quote, authorName, authorContext } (quote)}
    <figure class="co-voice">
      <blockquote><p>“{quote}”</p></blockquote>
      <figcaption>{authorName}{#if authorContext}, {authorContext}{/if}</figcaption>
    </figure>
  {/each}
</div>
