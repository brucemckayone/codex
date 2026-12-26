<!--
  @component The one thing to do about a plan, by where it stands for this
  person: join, change to it, put it right; or what is said where there is
  nothing to press. Theirs has the way to look after it beside.

  A button that waits says so and stays where it is: `disabled` would drop
  the focus of whoever pressed it.
-->
<script lang="ts">
  import type { PlanState } from '$lib/pricing/plan-state';
  import type { SubscriptionTier } from '$lib/types';
  import * as m from '$paraglide/messages';
  import type { Till } from './props';
  import { actWords } from './words';

  interface Props {
    tier: SubscriptionTier;
    stands: PlanState;
    till: Till;
    /** It is the only plan there is: its button need not name it. */
    only: boolean;
    /** The page's one large button, and not one in a list. */
    main?: boolean;
    /** Only the button: what else there is to say is said elsewhere. */
    bare?: boolean;
  }

  const { tier, stands, till, only, main = false, bare = false }: Props = $props();

  const { standing, change, checkout } = $derived(till);
  const act = $derived(stands.act);
  const words = $derived(actWords(stands, tier.name, till.by, only, standing.disputed));

  const busy = $derived.by(() => {
    switch (act.kind) {
      case 'subscribe':
        return checkout.opening === tier.id;
      case 'reactivate':
        return standing.reactivating;
      case 'resume':
        return standing.resuming;
      case 'update-payment':
        return standing.openingPayment;
      default:
        return false;
    }
  });

  function press() {
    if (busy || !words || !('press' in words)) return;
    switch (act.kind) {
      case 'subscribe':
        // One checkout at a time, whichever plan's button is pressed.
        if (checkout.opening === null) checkout.subscribe(tier);
        return;
      case 'reactivate':
        standing.reactivate();
        return;
      case 'resume':
        standing.resume();
        return;
      case 'update-payment':
        standing.updatePayment();
        return;
      case 'switch-interval':
        change.chooseInterval(tier);
        return;
      case 'switch':
        change.chooseTier(tier, act.way === 'up');
    }
  }
</script>

{#if words && 'press' in words}
  <button
    type="button"
    class={main ? 'dr-btn' : 'pn-btn'}
    aria-disabled={busy}
    data-testid={bare ? undefined : `tier-cta-${act.kind}`}
    onclick={press}
  >
    {busy ? (act.kind === 'subscribe' ? m.drawn_plans_joining() : m.drawn_plans_paying()) : words.press}
  </button>
{:else if words && 'said' in words && !bare}
  <p class="pn-said" data-testid="tier-cta-{act.kind}">{words.said}</p>
{/if}
{#if !bare}
  <!-- In the list it is under their own plan alone, and not under each that waits for it. -->
  {#if stands.current || (main && stands.manage)}
    <a class="pn-link" href="/membership" data-testid="tier-cta-manage"><span class="ink-under">{m.drawn_plans_look_after()}</span></a>
  {/if}
  {#if stands.current && standing.reactivateError}
    <p class="pn-err" role="alert" data-testid="tier-reactivate-error">{standing.reactivateError}</p>
  {/if}
  {#if stands.current && standing.resumeError}
    <p class="pn-err" role="alert" data-testid="tier-resume-error">{standing.resumeError}</p>
  {/if}
{/if}
