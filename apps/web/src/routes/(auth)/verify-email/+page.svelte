<script lang="ts">
  import { pageTitle } from '$lib/utils/page-title';
  import * as m from '$paraglide/messages';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import AuthLayout from '$lib/components/auth/AuthLayout.svelte';
  import Button from '$lib/components/ui/Button/Button.svelte';
  import Input from '$lib/components/ui/Input/Input.svelte';
  import Label from '$lib/components/ui/Label/Label.svelte';
  import { resendVerificationEmailForm } from '$lib/remote/auth.remote';
  import { keepPage } from '$lib/utils/remote-form';

  const { data } = $props();

  // `invalidateAll`: the layout was drawn before this page signed them in.
  onMount(() => {
    // A look goes on by itself, with the sun.
    if (data.joining || data.status !== 'success' || !data.signedIn) return;
    const { next } = data;
    const timer = setTimeout(() => goto(next, { invalidateAll: true }), 3000);
    return () => clearTimeout(timer);
  });

  const formAttrs = keepPage(resendVerificationEmailForm);
</script>

<svelte:head>
  <title>{pageTitle(m.auth_verify_email_title(), data.branding)}</title>
</svelte:head>

{#if data.joining && data.branding}
  <data.joining.Check {data} org={data.branding} />
{:else}
<AuthLayout title={data.status === 'success' ? 'Email Verified' : data.status === 'pending' ? 'Check Your Email' : 'Verification Failed'}>
  {#if data.status === 'success'}
    <div class="auth-success" role="status">
      <p>Your email is confirmed.</p>
    </div>
    <!-- Explicit link is the primary, JS-independent path forward. The
         onMount setTimeout above is a progressive enhancement that auto-
         advances JS users; without it (no/slow JS) this link still works.
         It loads the page afresh, for the same reason as `invalidateAll`. -->
    <p class="auth-footer" style="margin-top: var(--space-4);">
      <a href={data.next} class="auth-link" data-sveltekit-reload>
        {data.signedIn ? 'Continue' : 'Sign in'}
      </a>
    </p>
  {:else}
    {#if data.status === 'pending'}
      <p class="auth-footer" style="margin-bottom: var(--space-4);">
        We've sent a verification link to your email address. Click the link to verify your account.
      </p>
    {:else}
      <div class="auth-error" role="alert">
        <p>
          {data.why === 'expired'
            ? 'Invalid or expired verification link.'
            : "We couldn't confirm your email just now. Open the link again in a moment."}
        </p>
      </div>
    {/if}

    {#if resendVerificationEmailForm.result?.success && !resendVerificationEmailForm.pending}
      <div class="auth-success" role="alert">
        <p>{resendVerificationEmailForm.result.message}</p>
      </div>
    {:else}
      <p class="auth-footer" style="margin-bottom: var(--space-4);">
        Didn't receive it? Check your spam folder, or request a new link below.
      </p>
      <form {...formAttrs} class="auth-form">
        {#if data.redirect}
          <input type="hidden" name="redirect" value={data.redirect} />
        {/if}
        <div class="auth-field">
          <Label for="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            value={data.email ?? ''}
            placeholder="you@example.com"
            autocomplete="email"
            required
          />
        </div>

        <Button type="submit" loading={resendVerificationEmailForm.pending > 0} class="auth-submit">
          Resend verification email
        </Button>
      </form>
    {/if}

    <p class="auth-footer">
      Already verified? <a
        href="/login{data.redirect ? `?redirect=${encodeURIComponent(data.redirect)}` : ''}"
        class="auth-link">Sign in</a>.
    </p>
  {/if}
</AuthLayout>
{/if}
