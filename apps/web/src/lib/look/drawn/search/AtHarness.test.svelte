<!-- What asks for a search in the address, inside a component as it is in the frame. -->
<script lang="ts">
  import { onSought } from './at';

  const { open }: { open: () => void } = $props();
  onSought(() => open());
</script>
