<!-- The film picker reads the space's library. In a test it is only its name. -->
<script lang="ts">
  const { ariaLabel }: { ariaLabel: string } = $props();
</script>

<button type="button">{ariaLabel}</button>
