<!--
  @component A page's own field, on a pen line: it looks through the list on
  the page. Enter goes to the first thing found; on a phone it puts the
  keyboard away, so the list can be seen.
-->
<script lang="ts">
  import Icon from '../parts/Icon.svelte';

  interface Props {
    value: string;
    /** What it looks through, in the field and to a screen reader. */
    label: string;
    oninput: (words: string) => void;
    /** Enter, or the field was left. */
    onkeep: () => void;
    /** The first thing in the list, for Enter. */
    first: () => HTMLElement | null | undefined;
  }

  const { value, label, oninput, onkeep, first }: Props = $props();
  const id = $props.id();

  function onkeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    onkeep();
    if (matchMedia('(hover: none)').matches) event.currentTarget.blur();
    else first()?.focus();
  }
</script>

<div class="fl-q">
  <label for={id}><Icon name="search" /><span class="hid">{label}</span></label>
  <input
    {id}
    type="search"
    {value}
    placeholder={label}
    autocomplete="off"
    autocapitalize="none"
    spellcheck="false"
    enterkeyhint="search"
    oninput={(event) => oninput(event.currentTarget.value)}
    onblur={onkeep}
    {onkeydown}
  />
</div>
