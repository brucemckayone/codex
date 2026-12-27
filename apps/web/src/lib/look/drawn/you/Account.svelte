<!--
  @component Their account on You: the email they sign in with (shown only),
  the password, changed under its own row, and what stays on the Revelations
  account's pages. What the form does is `$lib/you/change-password.svelte`,
  as on today's page.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { changeYourPassword } from '$lib/remote/you-profile.remote';
  import type { LayoutUser } from '$lib/types';
  import { buildPlatformUrl } from '$lib/utils/subdomain';
  import { createPasswordChange, type PasswordRefusal } from '$lib/you/change-password.svelte';
  import { PASSWORD_MIN } from '$lib/you/password';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';

  const { user, labelledby }: { user: LayoutUser; labelledby: string } = $props();
  const uid = $props.id();

  let toggle = $state<HTMLButtonElement | null>(null);
  let first = $state<HTMLInputElement | null>(null);

  const change = createPasswordChange({
    email: () => user.email,
    toFirst: () => first?.focus({ preventScroll: true }),
    toToggle: () => toggle?.focus({ preventScroll: true }),
    asksForNow: true,
  });

  const SAID: Record<PasswordRefusal, () => string> = {
    '': () => '',
    none: m.drawn_you_pw_none,
    wrong: m.you_pw_wrong,
    short: m.you_pw_short,
    busy: m.you_pw_busy,
    failed: m.you_pw_failed,
  };
  const nowRefused = $derived(change.failed === 'none' || change.failed === 'wrong');

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && !change.busy) change.setOpen(false);
  }
</script>

<ul class="yu__set" aria-labelledby={labelledby}>
  <li class="yu__s yu__s--in">
    <span><b>{m.you_email()}</b><span class="yu__p">{m.you_email_line({ email: user.email })}</span></span>
  </li>
  <li>
    <button
      type="button"
      class="yu__s"
      aria-expanded={change.open}
      aria-controls="{uid}-pw"
      bind:this={toggle}
      onclick={() => change.setOpen(!change.open)}
    >
      <span><b>{m.you_password()}</b><span class="yu__p">{m.you_password_line()}</span></span>
      <span class="yu__go">{change.open ? m.you_close() : m.you_change()}<Icon name="down" /></span>
    </button>
    <div class="yu__pw" id="{uid}-pw">
      {#if change.open}
        <form class="yu__e" aria-label={m.you_pw_form()} novalidate aria-busy={change.busy} {onkeydown} {...change.form}>
          <label class="yu__f">
            <span>{m.you_pw_now()}</span>
            <input
              {...changeYourPassword.fields._currentPassword.as(change.show ? 'text' : 'password')}
              autocomplete="current-password"
              required
              readonly={change.busy}
              aria-invalid={nowRefused ? 'true' : undefined}
              aria-describedby={nowRefused ? `${uid}-err` : undefined}
              bind:this={first}
            />
          </label>
          <label class="yu__f">
            <span>{m.you_pw_new()}</span>
            <input
              {...changeYourPassword.fields._newPassword.as(change.show ? 'text' : 'password')}
              autocomplete="new-password"
              minlength={PASSWORD_MIN}
              required
              readonly={change.busy}
              aria-invalid={change.failed === 'short' ? 'true' : undefined}
              aria-describedby="{uid}-rule"
            />
          </label>
          <p class="yu__p" id="{uid}-rule">{m.you_pw_rule()}</p>
          <label class="yu__c">
            <input {...changeYourPassword.fields.signOutOthers.as('checkbox')} checked />
            <i aria-hidden="true"><Icon name="check" /></i>
            <span>{m.you_pw_others()}</span>
          </label>
          <p class="yu__err" id="{uid}-err" role="alert">{SAID[change.failed]()}</p>
          <div class="yu__act">
            <button type="submit" class="dr-btn" aria-disabled={change.busy} onclick={(event) => change.busy && event.preventDefault()}>
              {change.busy ? m.you_saving() : m.you_pw_save()}
            </button>
            <button type="button" class="yu__q ink-under" disabled={change.busy} onclick={() => change.setOpen(false)}>{m.you_cancel()}</button>
            <button type="button" class="yu__q ink-under" aria-pressed={change.show} onclick={change.toggleShow}>
              {change.show ? m.you_pw_hide() : m.you_pw_show()}
            </button>
          </div>
        </form>
        <form class="yu__forgot" {...change.forgot}>
          {m.you_pw_forgot()}
          <input type="hidden" name="email" value={user.email} />
          <button type="submit" class="yu__q ink-under">{m.you_pw_forgot_link()}</button>
        </form>
      {/if}
    </div>
  </li>
  <li>
    <a class="yu__s" href={buildPlatformUrl(page.url, '/account')}>
      <span><b>{m.you_revelations()}</b><span class="yu__p">{m.you_revelations_line()}</span></span>
      <span class="yu__go">{m.you_open()}<Icon name="right" /></span>
    </a>
  </li>
</ul>
