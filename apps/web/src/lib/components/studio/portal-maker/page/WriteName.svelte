<!--
  @component WriteName

  Writing a portal's name on the page itself, as large as the page says it, with
  nothing else on it to read (`hush.ts`). The page draws the letters and
  `InkBox` takes them.

  The whole page is the place to press. On a phone nothing takes the cursor by
  itself: its keyboard only opens for a press.

  @prop title    The name so far
  @prop asks     What is asked while there is none; the page shows it too
  @prop ontype   After each letter
  @prop ondone   Enter
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { hushAround } from '$lib/portal-maker/hush';
  import { LIMIT } from '$lib/portal-maker/limits';
  import InkBox from './InkBox.svelte';

  interface Props {
    title: string;
    asks: string;
    ontype: (title: string) => void;
    ondone: () => void;
  }
  const { title, asks, ontype, ondone }: Props = $props();

  let ink: ReturnType<typeof InkBox> | undefined = $state();
  const nameOnPage = () => document.querySelector('h1');

  $effect(() => {
    document.documentElement.toggleAttribute('data-name-asked', !title);
  });

  onMount(() => {
    const html = document.documentElement;
    html.setAttribute('data-naming', '');
    const hush = () => {
      const name = nameOnPage();
      if (name) hushAround(document.body, name);
    };
    hush();
    const changes = new MutationObserver(hush);
    changes.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      changes.disconnect();
      html.removeAttribute('data-naming');
      html.removeAttribute('data-name-asked');
      for (const word of document.querySelectorAll('[data-hush]')) word.removeAttribute('data-hush');
    };
  });

  /** Put the cursor in it. */
  export function write(): void {
    if (!matchMedia('(hover: none)').matches) ink?.write();
  }
</script>

<!-- The text box inside is the control. A press anywhere is a press on it. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="name" onmousedown={(e) => ink?.press(e)} ondblclick={(e) => ink?.pressTwice(e)}>
  <InkBox
    bind:this={ink}
    pieces={nameOnPage}
    text={title}
    {asks}
    label={asks}
    limit={LIMIT.title}
    enter="go"
    {ontype}
    {ondone}
  />
</div>

<style>
  .name {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    cursor: text;
  }

  :global(html[data-naming]),
  :global(html[data-naming] .pp-scroll) {
    overflow: hidden !important;
  }

  :global(html[data-naming] [data-hush]),
  :global(html[data-naming] :is(a, button, nav, summary, .pp-segs)) {
    visibility: hidden !important;
  }

  /* What is asked for is there to be written over: the page says it, fainter. */
  :global(html[data-name-asked] h1),
  :global(html[data-name-asked] h1 + [aria-hidden='true']) {
    opacity: 0.6;
  }
</style>
