<!--
  @component Changing plan, over the page: what it costs today and after, and
  one press that makes it. Every step, every answer and every word about money
  is the app's (`$lib/pricing/change.svelte`, `change-words`); this only draws
  them. It stands on the app's shared Dialog, so the keyboard stays in it.
-->
<script lang="ts">
  import * as Dialog from '$lib/components/ui/Dialog';
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import {
    changeTitle,
    clearedMoveWords,
    confirmLabel,
    creditNote,
    keepFirstWords,
    thenWords,
    twoStepsWords,
    waitWords,
    whileMovingWords,
  } from '$lib/pricing/change-words';
  import type { MessagePart } from '$lib/pricing/emphasis';
  import { formatPrice } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import type { Till } from './props';

  const { till }: { till: Till } = $props();
  const { standing, change } = $derived(till);
  const tier = $derived(change.tier);
  const move = $derived(standing.pendingMove);
  const step = $derived(change.step);
  const wait = $derived(
    change.preview && tier ? waitWords(change.preview, tier, standing, change.replacing) : null
  );
  const credit = $derived(change.preview ? creditNote(change.preview) : null);
</script>

{#snippet strong(parts: MessagePart[])}{#each parts as part, i (i)}{#if part.strong}<b>{part.text}</b>{:else}{part.text}{/if}{/each}{/snippet}
{#snippet wrong(say: string)}{#if say}<p class="pn-err" role="alert">{say}</p>{/if}{/snippet}
{#snippet button(id: string, words: string, press: () => void, busy = false)}
  <button type="button" class="dr-btn" aria-disabled={busy} data-testid="tier-change-dialog-{id}" onclick={() => busy || press()}>{busy ? m.drawn_plans_paying() : words}</button>
{/snippet}
{#snippet leave(id: 'cancel' | 'close', words: string)}
  <button type="button" class="pn-link" data-testid="tier-change-dialog-{id}" onclick={change.close}><span class="ink-under">{words}</span></button>
{/snippet}

<Dialog.Root bind:open={change.open} closeFocus={change.closeFocus}>
  <Dialog.Content size="sm" surface="base" overlay="dim" flush edge={false} closeButton={false}>
    <Dialog.Header>
      <div class="dr-over pn-ch pn-ch__t"><Dialog.Title>{changeTitle(change, standing, till.by)}</Dialog.Title></div>
    </Dialog.Header>
    <Dialog.Body>
      <div class="dr-over pn-ch">
        {#if change.notice && !(change.noticeTone === 'info' && change.switchError)}
          <p class="pn-ch__n" role="status" data-testid="tier-change-notice">{change.notice}</p>
        {/if}
        {#if step === 'keep_first' && tier && move}
          <p data-testid="tier-change-keep-first">{@render strong(keepFirstWords(move, tier))}</p>
          {@render wrong(change.keepError)}
        {:else if step === 'interval_while_moving' && move}
          <p data-testid="tier-change-interval-while-moving">{whileMovingWords(move, standing.planName)}</p>
          {@render wrong(change.keepError)}
        {:else if step === 'two_steps' && tier}
          <p>{m.pricing_change_two_steps_lede()}</p>
          <ol data-testid="tier-change-two-steps">
            {#each twoStepsWords(tier, standing) as words, i (i)}<li>{@render strong(words)}</li>{/each}
          </ol>
        {:else}
          <Awaits value={change.previewLoading ? PENDING : true}>
            {#snippet waiting()}
              <div aria-busy="true">
                <p><Skeleton words={24} /></p>
                <p><Skeleton words={34} order={1} /></p>
                <p><Skeleton words={52} order={2} /></p>
              </div>
            {/snippet}
            {#snippet children()}
              {#if change.previewError}
                {@render wrong(change.previewError)}
              {:else if change.preview && tier}
                {@const bill = thenWords(change.preview)}
                <dl>
                  <div class="pn-ch__now"><dt>{m.pricing_change_charged_today()}</dt><dd>{formatPrice(change.preview.amountDueCents)}</dd></div>
                  {#each change.preview.prorationLineItems as line, i (i)}
                    <div><dt>{line.description ?? m.drawn_plans_part()}</dt><dd>{line.amountCents < 0 ? '−' : '+'}{formatPrice(Math.abs(line.amountCents))}</dd></div>
                  {/each}
                  <div><dt>{bill.bills}</dt><dd>{bill.starting}</dd></div>
                </dl>
                {#if wait}
                  <p data-testid="tier-change-wait">{@render strong(wait.line)}</p>
                  {#if wait.aside && !change.switchError}<p class="pn-ch__s">{wait.aside}</p>{/if}
                {:else if credit}
                  <p class="pn-ch__s">{credit}</p>
                {/if}
                {@render wrong(change.switchError)}
                {#if change.switchError && change.clearedMove}
                  <p class="pn-ch__s" data-testid="tier-change-move-cleared">{clearedMoveWords(change.clearedMove, standing.planName)}</p>
                {/if}
              {/if}
            {/snippet}
          </Awaits>
        {/if}
      </div>
    </Dialog.Body>
    <Dialog.Footer>
      <div class="dr-over pn-ch pn-ch__f">
        {#each tier ? [tier] : [] as to (to.id)}
          {#if step === 'keep_first'}
            {@render button('continue', m.pricing_change_continue(), () => change.keepPlan(to), change.keeping)}
            {@render leave('cancel', m.pricing_change_cancel())}
          {:else if step === 'interval_while_moving'}
            {@render button('keep', m.pricing_change_keep_plan({ plan: standing.planName }), () => change.keepPlan(to), change.keeping)}
            {@render leave('close', m.pricing_refusal_close())}
          {:else if step === 'two_steps'}
            {@render button('first-step', m.pricing_change_start_first_step_month({ plan: to.name }), () => change.startFirstStep(to))}
            {@render leave('close', m.pricing_refusal_close())}
          {:else if change.refusedForGood}
            <!-- A retry would change nothing: one way out, and no Confirm. -->
            {@render leave('close', m.pricing_refusal_close())}
          {:else}
            {#if change.preview}
              {@render button('confirm', confirmLabel(change.preview), () => change.confirm(to), change.switching === to.id)}
            {:else if change.previewError}
              {@render button('retry', m.pricing_change_try_again(), () => change.ask(to))}
            {/if}
            {@render leave('cancel', m.pricing_change_cancel())}
          {/if}
        {/each}
      </div>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
