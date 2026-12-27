<!--
  @component LongText

  A creator's longer words, shown whole, or as their first sentences with a
  Read more beside them (Codex-4mxee.10.2; prototype H `kit/portalstory.js`
  longText: what a calm screen holds, the rest behind the button). A text a
  little over is shown whole. `wrap` puts a person's words in quotation marks.
  `word` names whose words they are for the portal maker, where they stand once
  and by themselves: not where they are folded.
-->
<script lang="ts">
  import { type LongText, lenOf } from '$lib/portals/sales/chapters';
  import More from './More.svelte';

  interface Props {
    long: LongText;
    cls?: string;
    /** The lengths at which it steps down a size. */
    a?: number;
    b?: number;
    wrap?: boolean;
    word?: string;
  }

  const { long, cls = 'ps-body', a = 240, b = 460, wrap = false, word }: Props = $props();

  const id = $props.id();
  let open = $state(false);
  const len = $derived(lenOf(long.text, a, b));
  const said = (text: string) => (wrap ? `“${text}”` : text);
</script>

{#if long.short === null}
  <p class={cls || undefined} data-len={len} data-word={wrap ? undefined : word}>{said(long.text)}</p>
{:else}
  <p class={cls || undefined} data-len={len} id="{id}-s" data-ps-short hidden={open}>
    {said(wrap ? long.short.replace(/…$/, ' …') : long.short)}
  </p>
  <p class={cls || undefined} data-len={len} id="{id}-f" hidden={!open}>{said(long.text)}</p>
  <More label="Read more" alt="Read less" controls="{id}-s {id}-f" bind:open />
{/if}
