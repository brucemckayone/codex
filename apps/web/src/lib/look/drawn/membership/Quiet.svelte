<!--
  @component One quiet line of Membership: its name at one side, and at the
  other what it says and what can be done. Its name takes the focus when
  something in it opens, or has been done.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    id: string;
    title: string;
    children: Snippet;
    /** Under its name: a portal's picture. */
    beside?: Snippet;
    level?: 2 | 3;
  }

  const { id, title, children, beside, level = 2 }: Props = $props();
</script>

<section class="mb__l" aria-labelledby={id}>
  <div>
    <svelte:element this={`h${level}`} class="mb__t" {id} tabindex="-1">{title}</svelte:element>
    {@render beside?.()}
  </div>
  <div>{@render children()}</div>
</section>
