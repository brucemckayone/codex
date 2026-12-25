<!--
  @component A small dot on a place: something is saved, or a payment needs
  them. Its words are for a screen reader, which the place reads out through
  `aria-describedby` (its `id`). Draw it from an `{#each}` of one, never as an
  `{#if}` child (async mode).
-->
<script lang="ts">
  interface Props {
    kind: 'saved' | 'due';
    /** What it says; none where the thing it is on already says it. */
    label?: string;
    id?: string;
  }

  const { kind, label, id }: Props = $props();
</script>

<span class="dr-dot" data-badge={kind} {id} aria-hidden={label ? undefined : 'true'}>
  {#if label}<span class="hid">{label}</span>{/if}
</span>
