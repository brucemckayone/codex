<!--
  @component A move that waits for the renewal, over the plans: what will
  happen and when, and one press that calls it off. Under it, what that press
  came to: each is a new line, and takes the focus, for the button it was
  pressed on may be gone. On screen only: nothing asks again by itself.
-->
<script lang="ts">
  import type { Attachment } from 'svelte/attachments';
  import { formatPrice, formatSentenceDate } from '$lib/utils/format';
  import {
    waitingMoveBody,
    waitingMoveKeepLabel,
    waitingMoveKeptLine,
    waitingMoveLandedLine,
    waitingMoveTitle,
  } from '$lib/utils/plan-label';
  import * as m from '$paraglide/messages';
  import type { Till } from './props';

  const { standing, keep }: Pick<Till, 'standing' | 'keep'> = $props();

  const takesFocus: Attachment<HTMLElement> = (line) => line.focus();

  const said = $derived.by(() => {
    const outcome = keep.outcome;
    switch (outcome?.kind) {
      case 'kept':
        return waitingMoveKeptLine(
          outcome.move,
          outcome.plan,
          outcome.date ? formatSentenceDate(outcome.date) : null,
          outcome.amountCents === null ? null : formatPrice(outcome.amountCents)
        );
      case 'failed':
        return keep.failedLine(keep.failedMove);
      case 'refused':
        return outcome.message;
      case 'landed':
        return outcome.move ? waitingMoveLandedLine(outcome.move) : m.pricing_refusal_change_unconfirmed();
      case 'unconfirmed':
        return outcome.reload ? m.pricing_refusal_change_unconfirmed_reload() : m.pricing_refusal_change_unconfirmed();
      default:
        return null;
    }
  });
</script>

{#if standing.moveShown || keep.outcome}
  <div class="pn-move dr-wrap">
    {#each standing.moveShown ? [standing.moveShown] : [] as move (move)}
      <div data-testid="plan-move-notice">
        <p id="plan-move-notice-text">
          <b>{waitingMoveTitle(move, formatSentenceDate)}</b>
          <span>{waitingMoveBody(move, standing.planName, formatSentenceDate)}</span>
        </p>
        <button type="button" class="pn-btn" aria-disabled={keep.busy} data-testid="plan-move-keep" onclick={keep.fromNotice}>
          {keep.busy ? m.drawn_plans_paying() : waitingMoveKeepLabel(move)}
        </button>
      </div>
    {/each}
    {#each keep.outcome ? [keep.outcome] : [] as outcome (outcome)}
      <p
        class="pn-move__o"
        tabindex="-1"
        role={outcome.kind === 'kept' || outcome.kind === 'landed' ? 'status' : 'alert'}
        data-testid="plan-move-outcome"
        data-outcome={outcome.kind}
        {@attach takesFocus}
      >{said}</p>
    {/each}
  </div>
{/if}
