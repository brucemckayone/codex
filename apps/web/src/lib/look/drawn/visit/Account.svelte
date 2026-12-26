<!--
  @component Their name in the bar, and what it opens: their account, their
  library, the studio, and the way out. In the platform's own menu, drawn as a
  card's is (`../parts/CardMenu`). Read only for somebody signed in who has not
  joined; until it is here their name is a link to their account.
-->
<script lang="ts">
  import { signOut } from '$lib/auth/sign-out';
  import * as DropdownMenu from '$lib/components/ui/DropdownMenu';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import type { AccountWay } from './account';

  interface Props {
    name: string;
    /** Which of their accounts this is. */
    email: string;
    ways: readonly AccountWay[];
  }

  const { name, email, ways }: Props = $props();
</script>

<DropdownMenu.Root positioning={{ placement: 'bottom-end', gutter: 2 }}>
  <DropdownMenu.Trigger class="vb-me"><span class="ink-under"><span>{name}</span></span></DropdownMenu.Trigger>
  <DropdownMenu.Content class="cmenu" aria-label="{name}, {email}">
    <!-- For the eye alone: a menu reads out its name and what can be pressed. -->
    <p class="vb-who" aria-hidden="true">{email}</p>
    {#each ways as { href, label, icon } (href)}
      <DropdownMenu.Item class="cmenu__i" {href}><Icon name={icon} />{label}</DropdownMenu.Item>
    {/each}
    <DropdownMenu.Item class="cmenu__i" onclick={() => void signOut()}><Icon name="out" />{m.you_sign_out()}</DropdownMenu.Item>
  </DropdownMenu.Content>
</DropdownMenu.Root>
