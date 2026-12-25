<!--
  @component The card each plan pays with, and changing it on Stripe's own
  page. On its way, not read, none kept, one, or two plans on two cards.
-->
<script lang="ts">
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { brandName, type OpenedMembership } from '$lib/membership/opened.svelte';
  import * as m from '$paraglide/messages';
  import Quiet from './Quiet.svelte';

  const { opened, id }: { opened: OpenedMembership; id: string } = $props();

  /** Nothing here renews: no card is kept. */
  const none = $derived(opened.member === null && opened.plansHeld.length === 0);
</script>

{#snippet go()}
  <button type="button" class="mb__q ink-under" disabled={opened.cardOpening} onclick={opened.changeCard}>
    {opened.cardOpening ? m.membership_card_opening() : m.membership_card_change()}<span class="hid">, {m.drawn_mb_card()}</span>
  </button>
{/snippet}

<Quiet {id} title={m.drawn_mb_card()}>
  {#if none}
    <p>{m.membership_card_none()}. {m.membership_card_none_line()}</p>
  {:else}
    <Awaits value={opened.cards ?? PENDING}>
      {#snippet waiting()}
        <div aria-hidden="true">
          <p><Skeleton words={36} /></p>
          <p class="mb__note"><Skeleton words={80} /></p>
          <div class="mb__act"><span class="mb__q"><Skeleton words={7} /></span></div>
        </div>
      {/snippet}
      {#snippet children(read)}
        {#if !read.ok || opened.cardRows.length === 0}
          <p role="status">{m.membership_card_failed()}</p>
          <div class="mb__act">
            {#if !read.ok}<button type="button" class="mb__q ink-under" onclick={opened.retryCards}>{m.membership_try_again()}</button>{/if}
            {@render go()}
          </div>
        {:else}
          {#each opened.cardRows as row (row.key)}
            <p>
              <b>{m.membership_card({ brand: brandName(row.card.brand), last4: row.card.last4 })}.</b>
              {row.failing
                ? m.membership_card_declined()
                : m.membership_card_expires({ month: String(row.card.expMonth).padStart(2, '0'), year: String(row.card.expYear) })}
              {#if opened.cardRows.length > 1}{m.membership_card_pays({ plans: row.plans.join(', ') })}{/if}
            </p>
          {/each}
          <p class="mb__note">{m.membership_card_note()}</p>
          <div class="mb__act">{@render go()}</div>
        {/if}
      {/snippet}
    </Awaits>
  {/if}
</Quiet>
