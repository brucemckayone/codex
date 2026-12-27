<!--
  @component A move, before it is made: what it costs is asked for, and said
  in the preview's own figures; one button makes it, and one leaves it. The
  same for the membership and for a portal's plan. Every step and every
  refusal is `$lib/membership/plan-change.svelte`'s.
-->
<script lang="ts" generics="P extends { takesEffect: 'now' | 'period_end' }">
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import type { ChangePhase, MoveRefusal } from '$lib/membership/plan-change.svelte';
  import * as m from '$paraglide/messages';

  interface Props {
    change: {
      moved: boolean;
      preview: P | null;
      phase: ChangePhase;
      previewFailed: boolean;
      refusal: MoveRefusal | null;
      retry(): Promise<void>;
    };
    /** What this move is, for a screen reader. */
    label: string;
    words: (preview: P) => { say: string; button: string };
    refused: (why: MoveRefusal | null) => string;
    onyes: () => void;
    onno: () => void;
  }

  const { change, label, words, refused, onyes, onno }: Props = $props();

  const asking = $derived(change.phase === 'previewing');
  const paying = $derived(change.phase === 'paying');
</script>

<div class="mb__sure" role="group" aria-label={label} aria-busy={asking || paying}>
  {#if change.moved}<p class="mb__note">{m.membership_price_moved()}</p>{/if}
  {#each change.preview ? [change.preview] : [] as preview (preview)}
    {@const said = words(preview)}
    <p>{said.say}</p>
    {#if change.refusal}<p class="mb__err" role="alert">{refused(change.refusal)}</p>{/if}
    <div class="mb__act">
      {#if change.phase === 'ready' || paying}
        <!-- Said to be off while it is made, never `disabled`: that would drop the focus. -->
        <button type="button" class="dr-btn" aria-disabled={paying} onclick={() => paying || onyes()}>
          {paying ? (preview.takesEffect === 'now' ? m.membership_paying() : m.membership_moving()) : said.button}
        </button>
      {/if}
      <!-- While it is made it waits with it: put away, nobody would hear what was paid for. -->
      <button type="button" class="mb__q ink-under" aria-disabled={paying} onclick={() => paying || onno()}>{m.membership_not_now()}</button>
    </div>
  {:else}
    {#if asking}
      <p class="hid" role="status">{m.membership_working()}</p>
      <p aria-hidden="true"><Skeleton words={96} /></p>
    {:else if change.phase === 'failed'}
      <p class="mb__err" role="alert">{change.previewFailed ? m.membership_preview_failed() : refused(change.refusal)}</p>
    {/if}
    <div class="mb__act">
      {#if change.previewFailed}
        <button type="button" class="dr-btn" onclick={() => change.retry()}>{m.membership_try_again()}</button>
      {/if}
      <button type="button" class="mb__q ink-under" onclick={onno}>{m.membership_not_now()}</button>
    </div>
  {/each}
</div>
