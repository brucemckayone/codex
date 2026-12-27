<!--
  @component What comes up from the foot of a phone, over the page: its name, a
  way to close it, what is in it, and what stays at its foot. It follows the
  finger down. The app's shared Dialog holds it: the keyboard stays in it,
  Escape and a press outside close it, and the focus goes back to what opened
  it. Back puts it away too (`./step.svelte`). That is drawn at the end of the page, so it brings its own paper.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import * as Dialog from '$lib/components/ui/Dialog';
  import * as m from '$paraglide/messages';
  import Icon from './Icon.svelte';
  import { pullDown } from './pull-down.svelte';
  import { step } from './step.svelte';

  interface Props {
    open: boolean;
    title: string;
    children: Snippet;
    /** Beside its name ("Clear"). */
    top?: Snippet;
    foot?: Snippet;
    /** Over a page that is dark whatever the theme. */
    dark?: boolean;
  }

  let { open = $bindable(), title, children, top, foot, dark = false }: Props = $props();

  const pull = pullDown(
    () => open,
    () => (open = false)
  );
  step(
    () => open,
    () => (open = false)
  );
</script>

<Dialog.Root bind:open>
  <Dialog.Content
    placement="bottom"
    motion="rise"
    maxWidth="40rem"
    maxHeight="88vh"
    flush
    closeButton={false}
    surface="base"
    overlay="dark"
    ontouchstart={pull.ontouchstart}
    ontouchmove={pull.ontouchmove}
    ontouchend={pull.ontouchend}
    ontouchcancel={pull.ontouchcancel}
  >
    <Dialog.Header>
      <div class="dr-over dr-sheet__t" class:in-dark={dark}>
        <i class="dr-sheet__g" aria-hidden="true"></i>
        <Dialog.Title class="dr-sheet__h">{title}</Dialog.Title>
        {@render top?.()}
        <button type="button" aria-label={m.common_close()} onclick={() => (open = false)}><Icon name="close" /></button>
      </div>
    </Dialog.Header>
    <Dialog.Body>
      <div class="dr-over dr-sheet__in" class:in-dark={dark}>{@render children()}</div>
    </Dialog.Body>
    <!-- Always there: the panel's room for the phone's own bar is in it. -->
    <Dialog.Footer>
      <div class="dr-over dr-sheet__f" class:in-dark={dark}>{@render foot?.()}</div>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
