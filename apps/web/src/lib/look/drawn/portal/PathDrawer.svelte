<!--
  @component The path on a phone: a drawer, from the left. It stands beside the
  practices and in none of them, so one pressed in it is on the page already
  while the drawer leaves. Back puts it away (`../parts/step.svelte`).
-->
<script lang="ts">
  import * as Dialog from '$lib/components/ui/Dialog';
  import type { InsideView } from '$lib/portals/inside/model';
  import type { Walk } from '$lib/portals/inside/walk.svelte';
  import * as m from '$paraglide/messages';
  import { carry } from '../filter/carry';
  import Icon from '../parts/Icon.svelte';
  import { onceBack, step } from '../parts/step.svelte';
  import PathList from './PathList.svelte';

  interface Props {
    walk: Walk;
    course: { title: string };
    open: boolean;
    /** What opened it: the focus goes back there, unless they went somewhere. */
    opener: HTMLElement | undefined;
  }

  let { walk, course, open = $bindable(), opener }: Props = $props();

  const here = $derived(walk.here?.n ?? null);
  const home = { kind: 'home' } as const;

  /** Gone somewhere: the place they went has the focus. */
  let went = false;
  $effect(() => {
    if (open) went = false;
  });
  step(
    () => open,
    () => (open = false)
  );
  /** One opened in another tab leaves this one as it was. */
  function leaveBy(view: InsideView, event: MouseEvent) {
    carry(event, walk.hrefOf(view), () => {
      went = view.kind === 'home' || view.n !== here;
      open = false;
      // The drawer's own step first: where they go is a step on the page's.
      onceBack(() => walk.go(view, event));
    });
  }
  /** The one they are at is in the middle of it. */
  function middle(node: HTMLElement) {
    const at = node.querySelector<HTMLElement>('[aria-current]');
    if (!at) return;
    const by = at.getBoundingClientRect().top - node.getBoundingClientRect().top;
    node.scrollTop = by - (node.clientHeight - at.offsetHeight) / 2;
  }
</script>

<Dialog.Root bind:open closeFocus={() => (went ? null : opener)}>
  <Dialog.Content variant="drawer" side="left" motion="slide" maxWidth="min(23rem, 100vw - 3rem)" flush edge={false} closeButton={false} surface="base" overlay="dark">
    <Dialog.Header><Dialog.Title class="sr-only">{m.drawn_inside_path()}</Dialog.Title></Dialog.Header>
    <Dialog.Body>
      <div class="pa-dr dr-over in-dark">
        <div class="pa-dr__s" {@attach middle}>
          <div class="pa-dr__h">
            <a href={walk.hrefOf(home)} onclickcapture={(event) => leaveBy(home, event)}>{course.title}</a>
            <button type="button" aria-label={m.common_close()} onclick={() => (open = false)}><Icon name="close" /></button>
          </div>
          <nav aria-label={m.drawn_inside_path()}>
            <PathList path={walk.path} part={walk.part} {here} hrefOf={walk.hrefOf} onGo={leaveBy} />
          </nav>
        </div>
      </div>
    </Dialog.Body>
  </Dialog.Content>
</Dialog.Root>
