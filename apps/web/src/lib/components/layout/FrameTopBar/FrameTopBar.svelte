<!--
  @component FrameTopBar

  The phone's top bar, for someone inside, below lg (prototype H, kit/app.css
  `.ap-bar`): the org's logo and name, which lead to For you, and You (the
  initial, or the person's picture), which opens the You page
  (Codex-4mxee.10.5; H's `data-go="you"`): your place, the settings, Sign
  out. From lg the sidebar holds both.

  It is sticky at the top of the page in the frame's glass, behind a
  hairline, and sets the height the page's own pinned rows sit under
  (`--frame-top-h`, the org layout's).
-->
<script lang="ts">
  import { page } from '$app/state';
  import { NavBadge } from '$lib/components/layout/NavBadge';
  import { dueBadgeLabel } from '$lib/membership/payment-due';
  import { usePaymentsDue } from '$lib/membership/payments-due.svelte';
  import type { LayoutOrganization, LayoutUser } from '$lib/types';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';

  interface Props {
    org: Pick<LayoutOrganization, 'name' | 'logoUrl'>;
    user: LayoutUser | null;
    /**
     * The org's id: a plan of its past due puts the payment dot on You
     * (Codex-4mxee.10.7, home-you U2: on the phone the dot goes on You in
     * the top bar), and You says so to a screen reader.
     */
    orgId?: string | null;
  }

  const { org, user, orgId = null }: Props = $props();

  const payments = usePaymentsDue(() => orgId);
  const payBadgeId = $props.id();
  const dueCount = $derived(payments.due.length);

  const onYou = $derived(page.url.pathname === '/you');

  const initial = $derived((Array.from(user?.name.trim() ?? '')[0] ?? '').toUpperCase());
</script>

<header class="frame-top">
  <a class="frame-top__brand" href="/">
    {#if org.logoUrl}
      <img class="frame-top__logo" src={org.logoUrl} alt="" />
    {/if}
    <span class="frame-top__name">{org.name}</span>
  </a>
  {#if user}
    <a
      class="frame-top__you"
      href="/you"
      aria-label={m.frame_you()}
      aria-current={onYou ? 'page' : undefined}
      aria-describedby={dueCount > 0 ? payBadgeId : undefined}
    >
      <span class="frame-top__av" aria-hidden="true">
        {#if user.image}
          <img src={getThumbnailUrl(user.image, 'sm')} alt="" />
        {:else}
          {initial}
        {/if}
        <!-- An each of one, never an {#if} child (async mode). Its words
             reach a screen reader through You's aria-describedby, which
             reads a hidden node it names. -->
        {#each dueCount > 0 ? [payBadgeId] : [] as id (id)}
          <NavBadge badge="payment" on="face" {id} label={dueBadgeLabel(dueCount)} />
        {/each}
      </span>
    </a>
  {/if}
</header>

<style>
  .frame-top {
    position: sticky;
    inset-block-start: 0;
    z-index: var(--z-sticky);
    display: flex;
    align-items: center;
    gap: var(--space-3);
    block-size: var(--frame-top-h);
    padding-inline: var(--space-4);
    /* The page's ground, a little see-through, blurred behind. */
    background: color-mix(in oklab, var(--color-background) 84%, transparent);
    -webkit-backdrop-filter: blur(var(--blur-lg)) saturate(1.4);
    backdrop-filter: blur(var(--blur-lg)) saturate(1.4);
    border-block-end: var(--border-width) var(--border-style) var(--color-border);
  }

  /* From lg the sidebar holds the name and You. */
  @media (--breakpoint-lg) {
    .frame-top {
      display: none;
    }
  }

  .frame-top__brand {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-inline-size: 0;
    margin-inline-end: auto;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    font-weight: var(--heading-weight, var(--font-semibold));
    text-decoration: none;
  }

  .frame-top__logo {
    flex: none;
    inline-size: max(2rem, var(--space-8));
    block-size: max(2rem, var(--space-8));
    object-fit: contain;
  }

  .frame-top__name {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .frame-top__you {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: var(--tap-target-min);
    block-size: var(--tap-target-min);
    padding: 0;
    border: none;
    border-radius: var(--radius-full);
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .frame-top__av {
    position: relative;
    display: grid;
    place-items: center;
    inline-size: max(2rem, var(--space-8));
    block-size: max(2rem, var(--space-8));
    /* Not clipped: the payment dot sits over its corner; the picture is
       rounded itself. */
    border-radius: var(--radius-full);
    background: var(--color-interactive-subtle);
    color: var(--color-link);
    font-weight: var(--font-semibold);
  }

  .frame-top__av img {
    inline-size: 100%;
    block-size: 100%;
    border-radius: inherit;
    max-inline-size: none;
    object-fit: cover;
  }

  .frame-top__brand:focus-visible,
  .frame-top__you:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .frame-top__brand:focus-visible {
    border-radius: var(--radius-md);
  }
</style>
