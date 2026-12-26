<!--
  @component One field: its name, a drawn line to write on, and under it what
  it needs. A password can be shown, once there is a script to show it. An
  email goes along to the next of these pages (`./typed-email`).
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import * as m from '$paraglide/messages';
  import { typedEmail } from './typed-email';

  interface Props extends Pick<HTMLInputAttributes, 'autocomplete' | 'inputmode' | 'enterkeyhint' | 'required'> {
    id: string;
    name: string;
    label: string;
    type?: 'text' | 'email' | 'password';
    value?: string;
    /** What it needs, where it was refused. */
    wrong?: string | null;
    /** It may be the wrong one: marked, with no words of its own. */
    doubted?: boolean;
    /** What it needs, said before. */
    hint?: string;
    testid?: string;
  }

  const { id, name, label, type = 'text', value = '', wrong = null, doubted = false, hint, testid, ...rest }: Props = $props();

  let shown = $state(false);
  // Without a script the button could do nothing, so it is not there.
  let ready = $state(false);
  onMount(() => {
    ready = true;
  });
  const secret = $derived(type === 'password');
  const under = $derived(wrong ?? hint);
</script>

<div class="jn-f" class:jn-f--bad={wrong || doubted}>
  <label for={id}>{label}</label>
  <!-- An address is read on the server too, so what is typed is never refused by the browser's own bubble. -->
  <input
    {...rest}
    {id}
    {name}
    type={secret && shown ? 'text' : type}
    {value}
    autocapitalize={type === 'text' ? undefined : 'none'}
    spellcheck="false"
    aria-invalid={wrong || doubted ? 'true' : undefined}
    aria-describedby={under ? `${id}-under` : undefined}
    data-testid={testid}
    {@attach type === 'email' && typedEmail}
  />
  {#if secret && ready}
    <button
      type="button"
      class="jn-see"
      aria-controls={id}
      aria-label={shown ? m.drawn_joining_hide_password() : m.drawn_joining_show_password()}
      onclick={() => (shown = !shown)}
    >{shown ? m.drawn_joining_hide() : m.drawn_joining_show()}</button>
  {/if}
  {#if under}<p class="jn-under" id="{id}-under">{under}</p>{/if}
</div>
