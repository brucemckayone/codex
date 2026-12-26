<!--
  @component A new password, drawn: the same form and answers as today's
  (`routes/(auth)/reset-password`). The link is good once, and for a while:
  one that is not says so, and has another sent.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { resetPasswordForm as form } from '$lib/remote/auth.remote';
  import { keepPage } from '$lib/utils/remote-form';
  import * as m from '$paraglide/messages';
  import Field from './Field.svelte';
  import { lostWords } from './lost';
  import Place from './Place.svelte';
  import Said from './Said.svelte';
  import { FIELD } from './wrong';

  let lost = $state<string | null>(null);
  const attrs = keepPage(form, (thrown) => (lost = lostWords(thrown)));

  const token = $derived(page.url.searchParams.get('token'));
  const sending = $derived(form.pending > 0);
  const answer = $derived(sending ? undefined : form.result);
  /** The link was refused. Any other refusal may go through in a moment. */
  const refused = $derived(answer && !answer.success ? (answer.error ?? '') : null);
  const old = $derived(!token || (refused !== null && /token/i.test(refused)));
  const password = $derived(form.fields._password.issues());
  const again = $derived(form.fields._confirmPassword.issues());
</script>

{#if answer?.success}
  <Place title={m.drawn_joining_set_h()}>
    {#snippet say()}<p class="jn-lead" role="status">{m.drawn_joining_set_say()}</p>{/snippet}
    <div class="jn-acts"><a class="dr-btn" href="/login">{m.drawn_visit_sign_in()}</a></div>
  </Place>
{:else if old}
  <Place title={m.drawn_joining_old_h()}>
    {#snippet say()}<p class="jn-lead" role="alert">{m.drawn_joining_fresh_old_say()}</p>{/snippet}
    <div class="jn-acts"><a class="dr-btn" href="/forgot-password">{m.drawn_joining_fresh_ask()}</a></div>
  </Place>
{:else}
  <Place title={m.drawn_joining_fresh_h()} answer={password ?? again}>
    {#snippet say()}<p class="jn-lead">{m.drawn_joining_fresh_say()}</p>{/snippet}
    <form {...attrs} onsubmit={() => (lost = null)} novalidate>
      {#if lost || refused !== null}<Said>{lost ?? m.drawn_joining_not_now()}</Said>{/if}
      <input type="hidden" name="token" value={token} />
      <Field
        id="_password"
        name="_password"
        type="password"
        label={m.drawn_joining_new_password()}
        hint={m.drawn_joining_rule()}
        wrong={password?.length ? FIELD.newPassword() : null}
        autocomplete="new-password"
        enterkeyhint="next"
        required
      />
      <Field
        id="_confirmPassword"
        name="_confirmPassword"
        type="password"
        label={m.drawn_joining_again()}
        wrong={again?.length ? FIELD.again() : null}
        autocomplete="new-password"
        enterkeyhint="go"
        required
      />
      <div class="jn-acts">
        <button class="dr-btn" type="submit" aria-disabled={sending}>{sending ? m.drawn_joining_saving() : m.drawn_joining_save()}</button>
      </div>
    </form>
  </Place>
{/if}
