<!--
  @component The little menu of a card or a line: what can be done with this
  one (`./choices`), in the platform's own menu (its focus, its arrow keys,
  its place on the screen). Its drawing is the look's, and that Back puts it
  away (`./step.svelte`).
-->
<script lang="ts">
  import * as DropdownMenu from '$lib/components/ui/DropdownMenu';
  import * as m from '$paraglide/messages';
  import { type Choice, type ChoicesOf, choicesOf, savedIsFresh } from './choices';
  import Icon from './Icon.svelte';
  import { step } from './step.svelte';

  interface Props {
    title: string;
    /** What its choices are made from, asked as it opens. */
    of: () => ChoicesOf;
    class?: string;
  }

  const { title, of, class: name = 'cd__more' }: Props = $props();

  let open = $state(false);
  let choices = $state.raw<Choice[]>([]);

  step(
    () => open,
    () => (open = false)
  );

  function onOpenChange(opens: boolean) {
    if (!opens) return;
    choices = choicesOf(of());
    void savedIsFresh().then((read) => {
      if (read && open) choices = choicesOf(of());
    });
  }
</script>

<DropdownMenu.Root bind:open {onOpenChange} positioning={{ placement: 'bottom-end', gutter: 2 }}>
  <DropdownMenu.Trigger class={name} aria-label={m.for_you_card_more({ title })}>
    <Icon name="more" />
  </DropdownMenu.Trigger>
  <DropdownMenu.Content class="cmenu" aria-label={title}>
    {#each choices as choice (choice.icon)}
      <DropdownMenu.Item class="cmenu__i" href={choice.href} onclick={() => choice.act?.()}>
        <Icon name={choice.icon} />{choice.words}
      </DropdownMenu.Item>
    {/each}
  </DropdownMenu.Content>
</DropdownMenu.Root>
