<script lang="ts">
  import { page } from '$app/state';
  import AuthLayout from '$lib/components/auth/AuthLayout.svelte';
  import Button from '$lib/components/ui/Button/Button.svelte';
  import Input from '$lib/components/ui/Input/Input.svelte';
  import Label from '$lib/components/ui/Label/Label.svelte';
  import { resetPasswordForm } from '$lib/remote/auth.remote';
  import { keepPage } from '$lib/utils/remote-form';
  import { pageTitle } from '$lib/utils/page-title';
  import * as m from '$paraglide/messages';

  const { data } = $props();

  const token = $derived(page.url.searchParams.get('token'));
  const result = $derived(resetPasswordForm.result);
  const refused = $derived(result && !result.success ? result.error : null);
  /** The link is of no use: it has no code, or its code was refused. */
  const spent = $derived(!token || (!!refused && /token/i.test(refused)));
  /** What was wrong with the last try. */
  const said = $derived(refused ?? resetPasswordForm.fields.allIssues()?.[0]?.message);

  const formAttrs = keepPage(resetPasswordForm);
  // Sent before the script is awake, a form goes to its `action`, and what stands
  // there takes the place of the whole query: without the code in it the page came
  // back with none, and called a good link a bad one.
  const action = $derived(`${formAttrs.action}&token=${encodeURIComponent(token ?? '')}`);
</script>

<svelte:head>
  <title>{pageTitle(m.auth_reset_password_title(), data.branding)}</title>
</svelte:head>

{#if data.joining}
  <data.joining.Fresh />
{:else}
<AuthLayout title={m.auth_reset_password_title()}>
  {#if spent && !result?.success}
    <div class="auth-error" role={refused ? 'alert' : undefined}>
      <p>Invalid or missing reset token.</p>
    </div>
    <p class="auth-footer">
      <a href="/forgot-password" class="auth-link">Request a new one</a>
    </p>
  {:else if result?.success && !resetPasswordForm.pending}
    <div class="auth-success">
      <p>Password reset successfully!</p>
    </div>
    <p class="auth-footer">
      <a href="/login" class="auth-link">{m.auth_signin_link()}</a>
    </p>
  {:else}
    <form {...formAttrs} {action} class="auth-form">
      {#if said}
        <div class="auth-error" role="alert">
          <p>{said}</p>
        </div>
      {/if}

      <input type="hidden" name="token" value={token} />

      <div class="auth-field">
        <Label for="_password">{m.auth_password_label()}</Label>
        <Input
          id="_password"
          name="_password"
          type="password"
          required
        />
      </div>

      <div class="auth-field">
        <Label for="_confirmPassword">{m.auth_confirm_password_label()}</Label>
        <Input
          id="_confirmPassword"
          name="_confirmPassword"
          type="password"
          required
        />
      </div>

      <Button type="submit" loading={resetPasswordForm.pending > 0} class="auth-submit">
        {m.auth_reset_password_button()}
      </Button>
    </form>
  {/if}
</AuthLayout>
{/if}
