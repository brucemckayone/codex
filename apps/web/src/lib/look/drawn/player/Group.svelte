<!-- @component One choice of a few, in a row of words: the one it is, is underlined. -->
<script lang="ts" generics="T extends string | number">
  interface Props {
    name: string;
    of: readonly { is: T; words: string }[];
    now: T;
    onpick: (is: T) => void;
  }

  const { name, of, now, onpick }: Props = $props();
  const uid = $props.id();
</script>

<div class="ch" role="group" aria-labelledby="{uid}-h">
  <p class="ch__h" id="{uid}-h">{name}</p>
  <div class="ch__b">
    {#each of as one (one.is)}
      <button type="button" class="ink-under" aria-pressed={one.is === now} onclick={() => onpick(one.is)}>{one.words}</button>
    {/each}
  </div>
</div>
