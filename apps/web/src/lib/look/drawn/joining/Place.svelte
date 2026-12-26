<!--
  @component The bones of each of these pages: the big words on the horizon,
  what goes with them on the water, and the form where the light comes down.

  `answer` is what the server last said: when it changes, whoever is typing is
  taken to the first field that needs them.
-->
<script lang="ts">
  import { type Snippet, tick } from 'svelte';
  import { joiningOf } from './going-in.svelte';

  interface Props {
    title: string;
    say?: Snippet;
    children?: Snippet;
    answer?: unknown;
    /** They came in by the link in their email: the sun has yet to rise. */
    first?: boolean;
  }

  const { title, say, children, answer, first = false }: Props = $props();
  const going = joiningOf();
  let host = $state<HTMLElement>();

  $effect(() => {
    if (!answer) return;
    void tick().then(() => {
      const field = host?.querySelector<HTMLInputElement>('[aria-invalid="true"]');
      if (!field) return;
      field.focus();
      field.select();
      going.wrong(field);
    });
  });
</script>

<div class="dr-page jn" data-first={first ? '' : undefined} bind:this={host}>
  <h1 tabindex="-1">{title}</h1>
  {#if say}<div class="jn-say">{@render say()}</div>{/if}
  {#if children}<div class="jn-form">{@render children()}</div>{/if}
</div>
