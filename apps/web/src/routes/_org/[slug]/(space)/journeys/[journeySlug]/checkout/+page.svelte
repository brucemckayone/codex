<!--
  @component JourneyCheckout

  The offer/pay step — "one course, three ways in" (SPEC §7, FRONTEND-MAP §1
  checkout; prototype `docs/design/course-journeys/prototype/checkout.html`).

  An order-summary + payment SHELL over REAL data: the course and its order
  summary come from the frozen `getCoursePage` seam, and every offer — which
  ways in exist and what each one charges — comes from the authoritative
  `GET /courses/:id/offer` read (Codex-2pryk.2.4.3). Authored page-builder copy
  can only decorate a path that read returns; it can never invent one or set a
  price. The offer selection is fully interactive (radio-group → live fine print).

  The pay step is REAL (Codex-2pryk.2.4.4). The offer group + submit live inside a
  `form()` remote POST, so a purchase works with JavaScript off; the checked radio
  posts its canonical offer id and NOTHING else. No price, plan id, tier id or
  course id leaves this markup — the handler re-resolves the course from the slug
  and the amount from the offer, so a tampered payload cannot change what is
  charged. Stripe returns the buyer to `./success`, which waits for the webhook's
  entitlement write and then forwards to the journey dashboard.

  PALETTE (D6 · the `.jp` pattern): this surface takes the SHARED journey palette
  (`$lib/page-builder/journey-palette.css`) — the same derivation the sales page
  and the builder canvas use, so there is no longer a hand-synced copy here to
  drift. It follows the background the creator chose (`--brand-bg`, i.e. the
  per-page `brandOverrides` else the org brand) and auto-contrasts text off that
  background's lightness, so light and dark both read correctly. No hardcoded
  hex/px.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { heldLine } from '$lib/checkout/held';
  import { portalWays } from '$lib/checkout/portal-ways.svelte';
  import '$lib/page-builder/journey-palette.css';
  import { brandOverridesToStyleAttr } from '$lib/page-builder/render/brand-overrides';
  import { supportMailto } from '$lib/utils/support-mailto';
  import * as m from '$paraglide/messages';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const course = $derived(data.course);
  const offers = $derived(data.offers);
  const summary = $derived(data.summary);

  // Per-page brand overrides re-derive the palette for this subtree so the
  // checkout stays visually coherent with the sales page it continues.
  const brandStyle = $derived(brandOverridesToStyleAttr(data.brandOverrides));

  // Which way in is chosen (deep-linkable via `?offer=`, then theirs), and the
  // form that sends it: the same for every look (`$lib/checkout/portal-ways`).
  const ways = portalWays(() => data);
  const selectedOffer = $derived(ways.chosen);

  // Live fine print follows the chosen path's KIND, not just its cadence — a
  // tier is a whole-org membership that happens to include this course, so
  // describing it as a course subscription would misstate what is being bought.
  const fineText = $derived.by(() => {
    if (!selectedOffer) return '';
    switch (selectedOffer.kind) {
      case 'tier':
        return `Billed ${selectedOffer.priceLabel} ${selectedOffer.cadenceLabel} for ${selectedOffer.name} — ${course.title} plus everything else it includes. Cancel anytime from your account.`;
      case 'subscription':
        return `Billed ${selectedOffer.priceLabel} ${selectedOffer.cadenceLabel} for ${course.title}. Cancel anytime from your account.`;
      default:
        return `One payment. ${course.title} stays in your library for good.`;
    }
  });

  // The pay CTA. An anonymous buyer can still press it — the form redirects them
  // to sign in and back here with this selection intact — but saying so up front
  // is better than an unexplained detour mid-payment.
  const ctaLabel = $derived(
    data.signedIn ? 'Continue' : 'Sign in to continue'
  );
</script>

<svelte:head>
  <title>Choose your way into {course.title}</title>
  <!-- A per-user pay step is never a search target. -->
  <meta name="robots" content="noindex" />
</svelte:head>

{#snippet spark()}
  <svg
    class="mark"
    viewBox="0 0 16 16"
    width="16"
    height="16"
    aria-hidden="true"
    focusable="false"
  >
    <path
      d="M8 1l1.6 4.4L14 7l-4.4 1.6L8 13l-1.6-4.4L2 7l4.4-1.6L8 1z"
      fill="currentColor"
    />
  </svg>
{/snippet}

{#if data.drawn}
  <!-- The space draws this page itself (`$lib/look/pages`). -->
  <data.drawn.Page {data} journeySlug={page.params.journeySlug} />
{:else}
<section
  class="checkout journey-palette"
  data-org-brand={brandStyle ? '' : undefined}
  style={brandStyle}
>
  <div class="checkout__atmos" aria-hidden="true"></div>

  <!--
    `journey-palette--page` MUST sit on this inner element, not on `.checkout`
    itself: `--jp-ink` falls back to `--color-background`, so re-pointing
    `--color-background` on the element that derives the ladder would be a
    custom-property cycle. See `$lib/page-builder/journey-palette.css`.
  -->
  <div class="checkout__inner journey-palette--page">
    <a class="checkout__back" href={ways.salesHref}>← Back to {course.title}</a>

    <header class="co-head">
      {#if course.kicker}
        <p class="co-head__kicker">{course.kicker}</p>
      {/if}
      <h1 class="co-head__title">{data.disputeHold ? course.title : 'Choose your way in'}</h1>
      {#if data.headNote}
        <p class="co-head__note">{data.headNote}</p>
      {/if}
    </header>

    <div class="co-grid">
      <!-- LEFT: what you're getting -->
      <aside class="summary">
        <div class="summary__cover">
          <span class="summary__cover-kicker">{summary.kicker}</span>
          <h2 class="summary__cover-title">{summary.title}</h2>
        </div>
        <div class="summary__body">
          <!-- Facts only (`deriveCourseSummary`): a course with nothing to
               count yet has no list, never an empty one. -->
          {#if summary.bullets.length > 0}
            <ul class="summary__list">
              {#each summary.bullets as bullet (bullet)}
                <li class="summary__item">
                  <span class="summary__mark">{@render spark()}</span>
                  <span>{bullet}</span>
                </li>
              {/each}
            </ul>
          {/if}
          {#if !data.disputeHold}
            <p class="summary__taste">
              Meet the practice before you decide.
              <a href={ways.salesHref}>Watch the intro →</a>
            </p>
          {/if}
        </div>
      </aside>

      <!-- RIGHT: the ways in -->
      <div class="ways">
        {#if data.disputeHold}
          <!-- They paid already, and that payment is being looked into: no way
               in is offered, whatever is on sale. The words are the piece's. -->
          <div class="co-held" role="status">
            <h2>{m.access_paused_dispute_title()}</h2>
            <p>
              {heldLine(data.disputeHold)}
            </p>
            <a class="co-cta" href={supportMailto('Access issue')}>{m.access_contact_support()}</a>
          </div>
        {:else if offers.length > 0}
          <!--
            A REAL form POST (`form()` remote), not a click handler: the pay step
            must work with JS off. The checked radio supplies `offerId`; the
            server re-resolves it against the authoritative offer and resolves
            the PRICE from the course/plan/tier row, so nothing in this markup
            can influence what is charged.
          -->
          <form {...ways.attrs} class="co-form">
            <input
              type="hidden"
              name="journeySlug"
              value={page.params.journeySlug}
            />
            <!-- There from the start, so a line that comes is read out. -->
            <p class="co-gone" role="status">{#if ways.gone}{m.checkout_way_gone()}{/if}</p>
            <div
              class="offers"
              role="radiogroup"
              aria-label="Choose how to join {course.title}"
            >
            {#each offers as offer (offer.id)}
              <label class="offer" class:offer--selected={selectedOffer?.id === offer.id}>
                <input
                  class="offer__input"
                  type="radio"
                  name="offerId"
                  value={offer.id}
                  checked={selectedOffer?.id === offer.id}
                  onchange={() => ways.choose(offer.id)}
                />
                {#if offer.best}
                  <span class="offer__best">Best value</span>
                {/if}
                <span class="offer__radio" aria-hidden="true"></span>
                <div class="offer__body">
                  <h3 class="offer__name">{offer.name}</h3>
                  {#if offer.who}
                    <p class="offer__who">{offer.who}</p>
                  {/if}
                  {#if offer.blurb}
                    <p class="offer__blurb">{offer.blurb}</p>
                  {/if}
                  {#if offer.bullets.length > 0}
                    <ul class="offer__bullets">
                      {#each offer.bullets as item (item)}
                        <li>{item}</li>
                      {/each}
                    </ul>
                  {/if}
                </div>
                <div class="offer__price">
                  <span class="offer__price-amount">{offer.priceLabel}</span>
                  <span class="offer__price-cadence">{offer.cadenceLabel}</span>
                </div>
              </label>
            {/each}
            </div>

            <div class="co-actions">
              {#if data.enrolled}
                <a class="co-cta" href={ways.insideHref}>
                  Enter the journey <span aria-hidden="true">→</span>
                </a>
                <span class="co-actions__fine">
                  You already have access to {course.title}.
                </span>
              {:else}
                <button
                  type="submit"
                  class="co-cta"
                  disabled={ways.sending}
                >
                  {ways.sending
                    ? 'Taking you to checkout…'
                    : ctaLabel}
                  <span aria-hidden="true">→</span>
                </button>
                <span class="co-actions__fine">{fineText}</span>
              {/if}
            </div>

            {#if ways.problem}
              <p class="co-error" role="alert">
                {ways.problem}
              </p>
            {/if}
          </form>

          {#if data.priceNote}
            <p class="co-note">{data.priceNote}</p>
          {/if}

          <div class="co-trust">
            <span class="co-trust__item">
              <svg
                viewBox="0 0 16 16"
                width="14"
                height="14"
                aria-hidden="true"
                focusable="false"
              >
                <path
                  d="M8 1a3 3 0 0 0-3 3v2H4.5A1.5 1.5 0 0 0 3 7.5v6A1.5 1.5 0 0 0 4.5 15h7a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 11.5 6H11V4a3 3 0 0 0-3-3zm0 1.4A1.6 1.6 0 0 1 9.6 4v2H6.4V4A1.6 1.6 0 0 1 8 2.4z"
                  fill="currentColor"
                />
              </svg>
              Secure checkout
            </span>
            <span class="co-trust__sep" aria-hidden="true">·</span>
            <span class="co-trust__item">No hidden fees — VAT included</span>
            <span class="co-trust__sep" aria-hidden="true">·</span>
            <span class="co-trust__item">Cancel anytime, from your account</span>
          </div>
        {:else}
          <p class="co-note">
            {course.title} isn't open for enrolment just now.
            <a href={ways.salesHref}>Back to the journey →</a>
          </p>
        {/if}

        {#if data.testimonial}
          <figure class="co-proof">
            <blockquote class="co-proof__quote">
              “{data.testimonial.quote}”
            </blockquote>
            <figcaption class="co-proof__by">
              — {data.testimonial.authorName}{#if data.testimonial.authorContext}, {data
                  .testimonial.authorContext}{/if}
            </figcaption>
          </figure>
        {/if}
      </div>
    </div>
  </div>
</section>
{/if}

<style>
  /* ── Layout only — the palette comes from `journey-palette.css` ──────────────
     This block used to declare its own copy of the sales page's ~15-token
     palette, "kept in sync with JourneyRenderer" by hand. Both copies derived
     from `--color-brand-primary` at a hardcoded dark lightness with no light
     branch, so a creator on a light theme got a dark red checkout (Codex-gfg50).
     Both surfaces now share ONE derivation, so there is nothing left to keep in
     sync. */
  .checkout {
    position: relative;
    isolation: isolate;
    min-height: 100%;
    padding-block: var(--space-16) var(--space-24);
    padding-inline: var(--space-5);
    background: var(--jp-ink);
    color: var(--jp-text);
    overflow: clip;
  }

  /* A single warm ember bloom near the top, fading into the deep body. */
  .checkout__atmos {
    position: absolute;
    z-index: -1;
    inset: 0 0 auto 0;
    height: min(70svh, 44rem);
    pointer-events: none;
    /* Veil first = topmost: the ink's own colour, so it is invisible outside the
       bloom and washes the bloom back on a light page. See journey-palette.css. */
    background:
      linear-gradient(var(--jp-atmos-veil), var(--jp-atmos-veil)),
      radial-gradient(
        60% 50% at 50% 0%,
        color-mix(in oklab, var(--jp-ember) 20%, transparent),
        transparent 70%
      );
  }

  .checkout__inner {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    max-width: 68rem;
    margin-inline: auto;
  }

  .checkout__back {
    align-self: flex-start;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    text-decoration: none;
    transition: color var(--duration-fast) var(--ease-default);
  }

  .checkout__back:hover {
    color: var(--color-text);
    text-decoration: underline;
  }

  /* ── Head ────────────────────────────────────────────────────────────────── */
  .co-head {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    text-align: center;
    margin-block-end: var(--space-4);
  }

  .co-head__kicker {
    margin: 0;
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    letter-spacing: 0.22em;
    text-transform: uppercase;
    color: var(--color-brand-text);
  }

  .co-head__title {
    margin: 0;
    font-family: var(--font-heading);
    font-weight: var(--font-normal);
    font-size: var(--text-4xl);
    line-height: var(--leading-tight);
    letter-spacing: -0.01em;
    color: var(--color-heading);
    text-wrap: balance;
  }

  .co-head__note {
    margin: 0;
    font-size: var(--text-base);
    color: var(--color-text-secondary);
  }

  /* ── Grid ────────────────────────────────────────────────────────────────── */
  .co-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: var(--space-8);
    align-items: start;
  }

  @media (--breakpoint-md) {
    .co-grid {
      grid-template-columns: 1fr 1.5fr;
    }
  }

  /* ── Left: the summary ─────────────────────────────────────────────────────*/
  .summary {
    border-radius: var(--radius-card);
    overflow: hidden;
    border: var(--border-width) solid var(--color-border-subtle);
    background: color-mix(in oklab, var(--color-surface) 70%, transparent);
  }

  @media (--breakpoint-md) {
    .summary {
      position: sticky;
      top: var(--space-20);
    }
  }

  .summary__cover {
    display: grid;
    align-content: end;
    gap: var(--space-1);
    min-height: 7rem;
    padding: var(--space-4) var(--space-5);
    background: radial-gradient(
      120% 130% at 30% 0%,
      color-mix(in oklab, var(--color-brand-primary) 48%, var(--color-surface)),
      var(--color-background)
    );
  }

  .summary__cover-kicker {
    font-size: var(--text-xs);
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: color-mix(in oklab, var(--color-heading) 80%, transparent);
  }

  .summary__cover-title {
    margin: 0;
    font-family: var(--font-heading);
    font-weight: var(--font-normal);
    font-size: var(--text-2xl);
    line-height: var(--leading-tight);
    color: var(--color-heading);
  }

  .summary__body {
    padding: var(--space-5);
  }

  .summary__list {
    display: grid;
    gap: var(--space-2-5);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .summary__item {
    display: flex;
    gap: var(--space-2-5);
    font-size: var(--text-sm);
    line-height: var(--leading-normal);
    color: var(--color-text-secondary);
  }

  .summary__mark {
    flex-shrink: 0;
    display: inline-flex;
    color: var(--color-brand-text);
  }

  .summary__taste {
    margin: var(--space-4) 0 0;
    padding-block-start: var(--space-4);
    border-block-start: var(--border-width) solid var(--color-border-subtle);
    font-size: var(--text-sm);
    line-height: var(--leading-normal);
    color: var(--color-text-tertiary);
  }

  /* With no facts to list, there is nothing above it to rule off. */
  .summary__taste:first-child {
    margin-block-start: 0;
    padding-block-start: 0;
    border-block-start: none;
  }

  .summary__taste a {
    color: var(--color-brand-text);
    text-decoration: none;
    white-space: nowrap;
  }

  .summary__taste a:hover {
    text-decoration: underline;
  }

  /* ── Right: the ways in ─────────────────────────────────────────────────────*/
  .ways {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .offers {
    display: grid;
    gap: var(--space-4);
  }

  .offer {
    position: relative;
    display: grid;
    grid-template-columns: var(--space-6) 1fr auto;
    gap: var(--space-4);
    align-items: start;
    padding: var(--space-5) var(--space-5-5);
    border-radius: var(--radius-card);
    border: var(--border-width) solid var(--color-border-subtle);
    background: color-mix(in oklab, var(--color-surface) 65%, transparent);
    cursor: pointer;
    transition:
      border-color var(--duration-fast) var(--ease-default),
      background-color var(--duration-fast) var(--ease-default),
      transform var(--duration-fast) var(--ease-default);
  }

  .offer:hover {
    transform: translateY(-2px);
    border-color: var(--color-border-hover);
  }

  .offer--selected {
    border-color: var(--color-brand-primary);
    background: color-mix(in oklab, var(--color-brand-primary) 10%, transparent);
    box-shadow: inset 0 0 0 var(--border-width) var(--color-brand-primary);
  }

  /* The native radio drives selection + keyboard nav; it is visually replaced
     by `.offer__radio`, but stays focusable — the ring lands on the card. */
  .offer__input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }

  .offer:has(.offer__input:focus-visible) {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--focus-offset);
  }

  .offer__radio {
    inline-size: var(--space-5);
    block-size: var(--space-5);
    margin-block-start: var(--space-0-5);
    border-radius: var(--radius-full);
    border: var(--border-width-thick) solid var(--color-border-strong);
    display: grid;
    place-items: center;
    transition: border-color var(--duration-fast) var(--ease-default);
  }

  .offer--selected .offer__radio {
    border-color: var(--color-brand-primary);
  }

  .offer--selected .offer__radio::after {
    content: '';
    inline-size: var(--space-2-5);
    block-size: var(--space-2-5);
    border-radius: var(--radius-full);
    background: var(--color-brand-primary);
  }

  .offer__body {
    display: flex;
    flex-direction: column;
    gap: var(--space-1-5);
  }

  .offer__name {
    margin: 0;
    font-family: var(--font-heading);
    font-weight: var(--font-normal);
    font-size: var(--text-xl);
    color: var(--color-heading);
  }

  .offer__who {
    margin: 0;
    font-size: var(--text-xs);
    letter-spacing: 0.04em;
    color: var(--color-brand-text);
  }

  .offer__blurb {
    margin: 0;
    font-size: var(--text-sm);
    line-height: var(--leading-normal);
    color: var(--color-text-secondary);
  }

  .offer__bullets {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1) var(--space-4);
    margin: var(--space-1) 0 0;
    padding: 0;
    list-style: none;
  }

  .offer__bullets li {
    display: flex;
    gap: var(--space-1-5);
    font-size: var(--text-xs);
    color: var(--color-text-tertiary);
  }

  .offer__bullets li::before {
    content: '·';
    color: var(--color-brand-text);
  }

  .offer__price {
    text-align: end;
    white-space: nowrap;
  }

  /* Narrow screens: drop the price onto its own row under the body (mirrors the
     prototype's < ~780px reflow) so a long price never crushes the columns. */
  @media (--below-md) {
    .offer {
      grid-template-columns: var(--space-5) 1fr;
    }

    .offer__price {
      grid-column: 2;
      text-align: start;
    }
  }

  .offer__price-amount {
    display: block;
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    color: var(--color-heading);
  }

  .offer__price-cadence {
    display: block;
    font-size: var(--text-xs);
    color: var(--color-text-tertiary);
  }

  .offer__best {
    position: absolute;
    top: 0;
    left: var(--space-5-5);
    transform: translateY(-50%);
    padding: var(--space-1) var(--space-3);
    border-radius: var(--radius-full);
    font-size: var(--text-2xs, var(--text-xs));
    font-weight: var(--font-bold);
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--color-text-on-brand);
    background: var(--color-brand-primary);
  }

  /* ── Actions ────────────────────────────────────────────────────────────── */
  .co-actions {
    display: flex;
    align-items: center;
    gap: var(--space-5);
    flex-wrap: wrap;
  }

  .co-cta {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    padding: var(--space-4) var(--space-8);
    border: var(--border-width) solid transparent;
    border-radius: var(--radius-button);
    font-family: var(--font-body);
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    line-height: var(--leading-none);
    text-decoration: none;
    color: var(--color-text-on-brand);
    background: var(--color-brand-primary);
    cursor: pointer;
    transition:
      background-color var(--duration-fast) var(--ease-default),
      transform var(--duration-fast) var(--ease-default);
  }

  .co-cta:hover {
    background: var(--color-brand-primary-hover);
    color: var(--color-text-on-brand-hover);
  }

  .co-cta:active {
    transform: translateY(1px);
  }

  .co-cta:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--focus-offset);
  }

  /* In flight to Stripe — a second submit would open a second session. */
  .co-cta:disabled {
    opacity: var(--opacity-60);
    cursor: wait;
  }

  .co-cta:disabled:active {
    transform: none;
  }

  .co-actions__fine {
    font-size: var(--text-sm);
    color: var(--color-text-tertiary);
    max-width: 34ch;
  }

  /* The pay form owns the radio group AND the submit, so the checked radio is
     what gets posted. It contributes no layout of its own — the `ways` column
     already spaces its children. */
  .co-form {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .co-error {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    border: var(--border-width) solid var(--color-error);
    background: color-mix(in oklab, var(--color-error) 14%, transparent);
    font-size: var(--text-sm);
    color: var(--color-text);
  }

  .co-note {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-tertiary);
  }

  .co-note a {
    color: var(--color-brand-text);
    text-decoration: none;
  }

  .co-note a:hover {
    text-decoration: underline;
  }

  .co-gone {
    margin: 0;
    color: var(--color-text-primary);
  }

  /* Kept while it is empty, or its first words are not read out: only its gap goes. */
  .co-gone:empty {
    margin-block-end: calc(-1 * var(--space-6));
  }

  /* A payment being looked into: said where the ways in would be. */
  .co-held {
    display: grid;
    justify-items: start;
    gap: var(--space-3);
  }

  .co-held h2,
  .co-held p {
    margin: 0;
  }

  .co-held h2 {
    font-size: var(--text-xl);
    color: var(--color-text-primary);
  }

  /* ── Trust cues ─────────────────────────────────────────────────────────── */
  .co-trust {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-xs);
    color: var(--color-text-tertiary);
  }

  .co-trust__item {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
  }

  .co-trust__sep {
    opacity: 0.4;
  }

  /* ── Social proof ───────────────────────────────────────────────────────── */
  .co-proof {
    margin: 0;
    padding: var(--space-4) var(--space-5);
    border-radius: var(--radius-md);
    border: var(--border-width) solid var(--color-border-subtle);
    background: color-mix(in oklab, var(--color-surface) 55%, transparent);
  }

  .co-proof__quote {
    margin: 0;
    font-family: var(--font-heading);
    font-style: italic;
    font-size: var(--text-base);
    line-height: var(--leading-relaxed);
    color: var(--color-text-secondary);
  }

  .co-proof__by {
    margin-block-start: var(--space-2);
    font-size: var(--text-xs);
    color: var(--color-text-tertiary);
  }

  @media (prefers-reduced-motion: reduce) {
    .checkout__back,
    .offer,
    .co-cta {
      transition: none;
    }

    .offer:hover {
      transform: none;
    }
  }
</style>
