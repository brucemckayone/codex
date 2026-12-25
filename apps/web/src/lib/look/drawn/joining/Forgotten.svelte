<!--
  @component Forgotten your password, drawn: the same form and the same one
  answer as today's (`routes/(auth)/forgot-password`), whoever's address it is.
-->
<script lang="ts">
  import { forgotPasswordForm as form } from '$lib/remote/auth.remote';
  import { keepPage } from '$lib/utils/remote-form';
  import * as m from '$paraglide/messages';
  import Field from './Field.svelte';
  import { lostWords } from './lost';
  import Place from './Place.svelte';
  import Said from './Said.svelte';
  import { FIELD } from './wrong';

  let lost = $state<string | null>(null);
  const attrs = keepPage(form, (thrown) => (lost = lostWords(thrown)));
  /** What they typed, for the page to say it back. Never kept further than this. */
  let address = $state('');
  let again = $state(false);

  const sending = $derived(form.pending > 0);
  const sent = $derived(!!form.result?.success && !sending && !again);
  const issues = $derived(form.fields.email.issues());

  function onsubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    lost = null;
    again = false;
    address = String(new FormData(event.currentTarget).get('email') ?? '').trim();
  }
</script>

{#if sent}
  <Place title={m.drawn_joining_check_h()}>
    {#snippet say()}
      <p class="jn-lead" role="status">{address ? m.drawn_joining_check_forgotten({ email: address }) : m.drawn_joining_check_forgotten_plain()}</p>
    {/snippet}
    <p>{m.drawn_joining_nothing_yet()}</p>
    <div class="jn-acts"><button class="dr-btn" type="button" onclick={() => (again = true)}>{m.drawn_joining_send_again()}</button></div>
    <p class="jn-turn">{m.drawn_joining_remembered()} <a href="/login">{m.drawn_visit_sign_in()}</a></p>
  </Place>
{:else}
  <Place title={m.drawn_joining_forgotten()} answer={issues}>
    {#snippet say()}<p class="jn-lead">{m.drawn_joining_forgotten_say()}</p>{/snippet}
    <form {...attrs} {onsubmit} novalidate>
      {#if lost}<Said>{lost}</Said>{/if}
      <Field
        id="email"
        name="email"
        type="email"
        label={m.drawn_joining_email()}
        value={address}
        wrong={issues?.length ? FIELD.email() : null}
        inputmode="email"
        autocomplete="username"
        enterkeyhint="send"
      />
      <div class="jn-acts">
        <button class="dr-btn" type="submit" aria-disabled={sending}>{sending ? m.drawn_joining_sending() : m.drawn_joining_send()}</button>
      </div>
      <p class="jn-turn">{m.drawn_joining_remembered()} <a href="/login">{m.drawn_visit_sign_in()}</a></p>
    </form>
  </Place>
{/if}
