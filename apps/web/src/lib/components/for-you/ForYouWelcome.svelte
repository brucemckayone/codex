<!--
  @component ForYouWelcome

  The welcome at the top of For you (Org Home epic 5, Codex-4mxee.5.2;
  prototype H, kit/yours.js `ywel=ink`, `yink=soft`, decided after rounds Y2
  and Y3): "For me": where this person stands, and the year's saving, on a
  dark panel over the org's own shader, softened.

  THE SHADER. One shader hero per page: the org layout's fullpage shader is
  the only one. The panel is a window onto it (`ShaderWindow`, which copies
  the patch behind it, unblurred), under ONE even veil over the whole band,
  never patches behind the words (owner: patches were "terrible"). The veil
  multiplies in the brand's own deep colour, so the panel is dark in both
  themes, the shader's shapes show through it, and the words hold over any
  shader. With no shader live, the deep ground stands alone, lit from two
  corners by the brand's colours (round Y3's fallback).

  The standing streams (the subscription read is the slow one): the name is
  in the first paint, the lines under it fill in.
-->
<script lang="ts">
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import { ShaderWindow } from '$lib/components/ui/ShaderWindow';
  import { savingLine } from '$lib/for-you/yours';
  import type { ForYouRead, ForYouStanding } from '$lib/for-you/types';
  import { formatPrice, formatSentenceDate } from '$lib/utils/format';
  import * as m from '$paraglide/messages';

  interface Props {
    firstName: string;
    orgName: string;
    standing: Promise<ForYouRead<ForYouStanding>>;
  }

  const { firstName, orgName, standing }: Props = $props();

  /**
   * Where a member changes or keeps their plan: Your membership, inside the
   * org (Codex-4mxee.10.7; home-you U1). Switch to yearly arrives with the
   * yearly plan chosen.
   */
  const MEMBERSHIP_HREF = '/membership';
  const YEARLY_HREF = '/membership?change=year';

  function kickerOf(s: ForYouStanding): string {
    if (s.kind === 'team') return m.for_you_team_kicker({ org: orgName });
    if (s.kind === 'other') {
      return s.following
        ? m.for_you_follows_kicker({ org: orgName })
        : m.for_you_bought_kicker({ org: orgName });
    }
    if (s.due) return m.for_you_member_due_kicker({ tier: s.tierName });
    if (!s.periodEnd) return m.for_you_member_kicker_plain({ tier: s.tierName });
    const date = formatSentenceDate(s.periodEnd);
    return s.ending
      ? m.for_you_member_ending_kicker({ tier: s.tierName, date })
      : m.for_you_member_kicker({ tier: s.tierName, date });
  }

  function lineOf(s: ForYouStanding): string | null {
    if (s.kind === 'team') return m.for_you_team_line();
    if (s.kind === 'member') {
      return s.ending ? m.for_you_member_ending_line() : m.for_you_member_line();
    }
    return s.offer ? m.for_you_offer_line({ org: orgName }) : null;
  }
</script>

<header class="fy-wel">
  <div class="fy-wel__ground" aria-hidden="true">
    <!-- `levels`: the org's shader is soft, and pale in the light theme; its
         own light and shade, stretched to the full range, is what the veil
         shades from deep to the brand's colour, as H's smoke runs. -->
    <ShaderWindow levels>
      {#snippet fallback()}
        <span class="fy-wel__dusk"></span>
      {/snippet}
    </ShaderWindow>
    <span class="fy-wel__veil"></span>
  </div>

  <div class="fy-wel__lead">
    <Awaits value={standing}>
      {#snippet waiting()}
      <span class="fy-wel__wait" aria-hidden="true">
        <Skeleton width="var(--space-48)" height="var(--space-4)" />
      </span>
      {/snippet}
      {#snippet children(read)}
      {#if read.ok}
        <p class="fy-wel__kick">{kickerOf(read.value)}</p>
      {/if}
      {/snippet}
    </Awaits>

    <h1 class="fy-wel__hi">
      {firstName ? m.for_you_welcome_back({ name: firstName }) : m.for_you_welcome()}
    </h1>

    <Awaits value={standing}>
      {#snippet waiting()}
      <span class="fy-wel__wait" aria-hidden="true">
        <Skeleton width="calc(var(--space-48) + var(--space-32))" height="var(--space-5)" />
      </span>
      {/snippet}
      {#snippet children(read)}
      {#if read.ok}
        {@const s = read.value}
        {@const line = lineOf(s)}
        {#if line}<p class="fy-wel__line">{line}</p>{/if}
        {#if s.kind === 'member' && s.ending}
          <div class="fy-wel__acts">
            <a class="fy-wel__go" href={MEMBERSHIP_HREF}>{m.for_you_keep_membership()}</a>
            {#if s.saving}<p class="fy-wel__fine">{savingLine(s.saving)}</p>{/if}
          </div>
        {:else if s.kind === 'member' && s.saving && !s.due}
          <!-- No Switch to yearly while a payment is due (home-you U2). -->
          <p class="fy-wel__fine">
            {savingLine(s.saving)}
            <a class="fy-wel__link" href={YEARLY_HREF}>{m.for_you_switch_yearly()}</a>
          </p>
        {:else if s.kind === 'other' && s.offer}
          <div class="fy-wel__acts">
            <a class="fy-wel__go" href="/pricing">{m.for_you_become_member()}</a>
            <p class="fy-wel__fine">
              {s.offer.saving
                ? m.for_you_offer_fine({
                    month: formatPrice(s.offer.monthlyCents),
                    year: formatPrice(s.offer.saving.yearCents),
                    percent: String(s.offer.saving.percent),
                  })
                : m.for_you_offer_fine_monthly({
                    month: formatPrice(s.offer.monthlyCents),
                  })}
            </p>
          </div>
        {/if}
      {/if}
      {/snippet}
    </Awaits>
  </div>
</header>

<style>
  /* Dark in both themes (the owner: "it should be darker"). Its colours are
     the brand's own made deep, as org-brand.css derives its dark steps. */
  .fy-wel {
    --fy-wel-ground: oklch(from var(--color-brand-primary) 0.18 calc(c * 0.2) h);
    /* The veil's colour: the lightest the band can be, so the quiet line
       holds over 9:1 on it. As deep as H's panel (kit/yours.css `ink`). */
    --fy-wel-veil: oklch(from var(--color-brand-primary) 0.3 calc(c * 0.4) h);
    --fy-wel-ink: var(--color-neutral-50);
    --fy-wel-quiet: color-mix(in oklab, var(--color-neutral-50) calc(var(--opacity-80) * 100%), transparent);
    --fy-wel-line: color-mix(in oklab, var(--color-neutral-50) calc(var(--opacity-20) * 100%), transparent);
    position: relative;
    isolation: isolate;
    overflow: hidden;
    display: grid;
    padding: var(--space-8);
    border-radius: var(--radius-xl);
    background: var(--fy-wel-ground);
    box-shadow: inset 0 0 0 var(--border-width) var(--fy-wel-line);
    color: var(--fy-wel-ink);
    color-scheme: dark;
  }

  /* On the phone's frame it runs edge to edge under the top bar (prototype
     H, kit/phone.css): the page's gutter and top, read from For you. */
  @media (--below-lg) {
    .fy-wel {
      margin-inline: calc(-1 * var(--fy-gutter, 0px));
      margin-block-start: calc(-1 * var(--fy-top, 0px));
      padding-inline: var(--fy-gutter, var(--space-4));
      border-radius: 0;
      box-shadow: none;
    }
  }

  .fy-wel__ground {
    position: absolute;
    inset: 0;
    z-index: -1;
  }

  /* No shader live: the deep ground, lit from two corners. */
  .fy-wel__dusk {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(55% 95% at 88% 8%, color-mix(in oklab, oklch(from var(--color-brand-primary) 0.36 c h) 80%, transparent), transparent 72%),
      radial-gradient(48% 85% at 6% 100%, color-mix(in oklab, oklch(from var(--color-brand-accent) 0.42 c h) 60%, transparent), transparent 70%),
      var(--fy-wel-ground);
  }

  /* ONE even veil over the whole band, over the live shader only (H,
     kit/yours.css `ink`; never patches behind the words). It MULTIPLIES: the
     band keeps the shader's own light and shade, in the brand's colour, and
     is never lighter than the veil itself, so the words hold over any shader
     at least the contrast they hold on the veil alone. An 80% cover of the
     deep ground left a flat dark panel: the shader was "not there". */
  .fy-wel__veil {
    position: absolute;
    inset: 0;
    display: none;
    background: var(--fy-wel-veil);
    mix-blend-mode: multiply;
  }

  :global(.shader-window[data-live]) ~ .fy-wel__veil {
    display: block;
  }

  .fy-wel__lead {
    display: grid;
    gap: var(--space-2);
    min-inline-size: 0;
    max-inline-size: var(--container-sm);
  }

  .fy-wel p {
    margin: 0;
  }

  .fy-wel__wait {
    display: block;
    max-inline-size: 100%;
    opacity: var(--opacity-40);
  }

  .fy-wel__kick {
    font-size: var(--text-sm);
    color: var(--fy-wel-quiet);
    overflow-wrap: anywhere;
  }

  .fy-wel__hi {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-3xl);
    line-height: var(--leading-tight);
    color: var(--fy-wel-ink);
    overflow-wrap: anywhere;
    text-wrap: balance;
  }

  .fy-wel__line {
    font-size: var(--text-lg);
    line-height: var(--leading-snug);
    text-wrap: pretty;
  }

  .fy-wel__acts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-4);
    margin-block-start: var(--space-2);
  }

  .fy-wel__fine {
    font-size: var(--text-sm);
    color: var(--fy-wel-quiet);
    text-wrap: pretty;
  }

  /* The panel's one action: the brand's own fill and its own ink. */
  .fy-wel__go {
    display: inline-flex;
    align-items: center;
    min-block-size: var(--tap-target-min);
    padding-inline: var(--space-5);
    border-radius: var(--radius-md);
    background: var(--color-brand-primary);
    color: var(--color-text-on-brand);
    font-weight: var(--font-semibold);
    text-decoration: none;
    transition: background-color var(--duration-fade) var(--ease-fade);
  }

  .fy-wel__go:hover {
    background: var(--color-brand-primary-hover);
  }

  .fy-wel__link {
    color: var(--fy-wel-ink);
    font-weight: var(--font-medium);
    text-decoration: underline;
    text-decoration-color: color-mix(in oklab, currentColor 55%, transparent);
    text-underline-offset: 0.2em;
    white-space: nowrap;
  }

  .fy-wel__go:focus-visible,
  .fy-wel__link:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  @media (--below-md) {
    .fy-wel {
      padding: var(--space-6) var(--space-5);
    }

    .fy-wel__hi {
      font-size: var(--text-2xl);
    }
  }
</style>
