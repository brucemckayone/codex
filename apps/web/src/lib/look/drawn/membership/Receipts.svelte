<!--
  @component Everything they have paid for here, in one list, newest first,
  each with its own receipt at Stripe. On its way, not read, none, a few, or
  more to ask for.
-->
<script lang="ts">
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import type { OpenedMembership } from '$lib/membership/opened.svelte';
  import { RECEIPTS_SHOWN, receiptDate, stateWords } from '$lib/membership/receipts';
  import { formatPriceSaid } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import Quiet from './Quiet.svelte';

  const { opened, id, orgName }: { opened: OpenedMembership; id: string; orgName: string } = $props();

  const read = $derived(opened.receiptsFailed ? 'failed' : opened.receiptsKnown ? 'in' : PENDING);
</script>

<Quiet {id} title={m.membership_receipts()}>
  <Awaits value={read}>
    {#snippet waiting()}
      <ul class="mb__r" aria-hidden="true">
        {#each { length: 3 }, i (i)}
          <li class="mb__rc"><span><b><Skeleton words={12} order={i} /></b><span class="mb__soft"><Skeleton words={24} order={i} /></span></span><span><Skeleton words={3} order={i} /></span></li>
        {/each}
      </ul>
    {/snippet}
    {#snippet children(is)}
      {#if is === 'failed'}
        <p role="status">{m.membership_rc_failed()}</p>
        <div class="mb__act"><button type="button" class="mb__q ink-under" onclick={opened.retryReceipts}>{m.membership_try_again()}</button></div>
      {:else if opened.receipts.length === 0}
        <p>{m.membership_rc_empty({ org: orgName })}</p>
      {:else}
        <ul class="mb__r" id="{id}-all">
          {#each opened.receiptsShown as receipt (receipt.key)}
            {@const when = receiptDate(receipt.at)}
            {@const label = m.membership_receipt_label({ what: receipt.what, date: when })}
            <li class="mb__rc">
              <span>
                <b>{receipt.what}</b>
                <span class="mb__soft">{m.drawn_mb_receipt_line({ kind: receipt.kind, date: when })}{#if receipt.state !== 'paid'}{' '}<b>{stateWords(receipt.state)}.</b>{/if}</span>
              </span>
              <span class="mb__cost">{formatPriceSaid(receipt.cents)}</span>
              <span class="mb__go">
                {#if receipt.state !== 'open'}
                  {#if receipt.source.type === 'purchase'}
                    <button type="button" class="mb__q ink-under" disabled={opened.receiptOpening === receipt.key} aria-label={label} onclick={() => opened.openPurchaseReceipt(receipt)}>
                      {opened.receiptOpening === receipt.key ? m.membership_card_opening() : m.membership_receipt()}
                    </button>
                  {:else if receipt.source.url}
                    <a class="mb__q ink-under" href={receipt.source.url} aria-label={label}>{m.membership_receipt()}</a>
                  {/if}
                {/if}
              </span>
            </li>
          {/each}
        </ul>
        {#if opened.moreReceipts || opened.receipts.length > RECEIPTS_SHOWN}
          <button type="button" class="mb__q ink-under" aria-expanded={opened.showAll} aria-controls="{id}-all" disabled={opened.loadingMore} onclick={opened.more}>
            {opened.moreReceipts
              ? opened.showAll
                ? m.membership_rc_more()
                : m.membership_rc_all()
              : opened.showAll
                ? m.membership_rc_fewer()
                : `${m.membership_rc_all()} ${opened.receipts.length}`}
          </button>
        {/if}
      {/if}
    {/snippet}
  </Awaits>
</Quiet>
