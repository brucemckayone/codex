<!-- @component A drawn icon, 24px, in the colour of the words beside it. -->
<script lang="ts">
  import { type IconName, iconPath } from '../draw/icons';

  const { name, class: className = '' }: { name: IconName; class?: string } = $props();
</script>

<svg class="ink-i {className}" viewBox="0 0 24 24" aria-hidden="true"><path d={iconPath(name)} /></svg>
