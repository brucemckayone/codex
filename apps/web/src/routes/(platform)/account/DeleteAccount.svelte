<!--
  @component Deleting the account. Not while a plan still renews: without the
  account nobody could sign in to stop it. Then each such plan is named, with
  where it stands and the way to end it, in place of the form.
-->
<script lang="ts">
  import { MANAGE_PATH } from '@codex/urls';
  import type { AccountPlan } from '@codex/shared-types';
  import { enhance } from '$app/forms';
  import { invalidateAll } from '$app/navigation';
  import { page } from '$app/state';
  import { Alert, Button } from '$lib/components/ui';
  import { formatSentenceDate } from '$lib/utils/format';
  import { buildOrgUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';

  interface Props {
    /** Null when they could not be read: the deletion itself asks again. */
    plans: AccountPlan[] | null;
    /** Why the last try was refused. */
    message?: string;
  }

  const { plans, message }: Props = $props();

  const renewing = $derived((plans ?? []).filter(({ state }) => state !== 'ending'));
  /** Set to end, and paid for until then: what they would give up. */
  const timeLeft = $derived((plans ?? []).filter(({ openUntil }) => openUntil !== null));

  // Typed-DELETE confirmation gate.
  let confirmed = $state('');
  let deleting = $state(false);
  const canDelete = $derived(confirmed === 'DELETE');

  function whereItStands({ state, renewsAt }: AccountPlan): string {
    switch (state) {
      case 'due':
        return m.account_plan_due();
      case 'paused':
        return m.account_plan_paused();
      case 'held':
        return m.account_plan_held();
      default:
        return renewsAt ? m.account_plan_renews({ date: formatSentenceDate(renewsAt) }) : '';
    }
  }

  /**
   * Where it is ended: in its space, by the address that leads anybody to what
   * they pay for there. The platform's own page lists what a space doesn't
   * show: one that is closed, and a paused membership.
   */
  function wayToEnd({ space, kind, state }: AccountPlan): { href: string; say: string } {
    if (!space || space.closed || (kind === 'membership' && state === 'paused')) {
      return { href: MANAGE_PATH, say: m.account_plan_end_here() };
    }
    return {
      href: buildOrgUrl(page.url, space.slug, MANAGE_PATH),
      say: m.account_plan_end_at({ space: space.name }),
    };
  }

  // Back from a space, where one was ended: the browser may show this page as
  // it was left.
  function onpageshow(event: PageTransitionEvent) {
    if (event.persisted) void invalidateAll();
  }
</script>

<svelte:window {onpageshow} />

{#snippet named({ name, kind, interval, space }: AccountPlan)}
  <b>{name}</b>{#if kind === 'portal'}, {interval === 'year' ? m.account_plan_year() : m.account_plan_month()}{space ? ',' : ''}{/if}{#if space}{' '}{m.account_plan_at({ space: space.name })}{/if}
{/snippet}

<section class="danger-zone" aria-labelledby="danger-zone-title">
  <h2 id="danger-zone-title" class="danger-zone__title">
    {m.account_danger_zone_title()}
  </h2>
  <div class="danger-card">
    {#if message}
      <Alert variant="error">{message}</Alert>
    {/if}

    {#if renewing.length > 0}
      <div class="danger-card__text" data-testid="account-delete-not-yet">
        <h3>{m.account_delete_not_yet()}</h3>
        <p>{renewing.length === 1 ? m.account_delete_not_yet_one() : m.account_delete_not_yet_many()}</p>
        <ul class="plans">
          {#each renewing as plan (plan.id)}
            {@const way = wayToEnd(plan)}
            <li class="plans__one" data-testid="account-renewing-plan">
              <span>{@render named(plan)} · {whereItStands(plan)}</span>
              <a class="plans__way" href={way.href}>{way.say}</a>
            </li>
          {/each}
        </ul>
      </div>
    {:else}
      <div class="danger-card__text">
        <h3>{m.account_delete_title()}</h3>
        <p>{m.account_delete_description()}</p>
        {#if timeLeft.length > 0}
          <div data-testid="account-delete-time-left">
            <p class="danger-card__note">{m.account_delete_time_left()}</p>
            <ul class="plans">
              {#each timeLeft as plan (plan.id)}
                <li>{@render named(plan)}, {m.account_plan_until({ date: formatSentenceDate(plan.openUntil ?? '') })}</li>
              {/each}
            </ul>
          </div>
        {/if}
      </div>

      <form
        method="POST"
        action="?/deleteAccount"
        class="danger-card__form"
        use:enhance={() => {
          deleting = true;
          return async ({ result, update }) => {
            await update();
            // Refused: a plan may have turned up since the page was drawn.
            if (result.type === 'failure') await invalidateAll();
            deleting = false;
          };
        }}
      >
        <div class="danger-card__field">
          <label class="field-label" for="deleteConfirm">
            {m.account_delete_confirm_label()}
          </label>
          <input
            id="deleteConfirm"
            name="confirm"
            class="field-input"
            bind:value={confirmed}
            placeholder="DELETE"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
          />
        </div>

        <Button type="submit" variant="destructive" disabled={!canDelete} loading={deleting}>
          {m.account_delete_button()}
        </Button>
      </form>
    {/if}
  </div>
</section>

<style>
  .danger-zone {
    margin-top: var(--space-10);
    padding-top: var(--space-6);
    border-top: var(--border-width) var(--border-style) var(--color-border);
  }

  .danger-zone__title {
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
    color: var(--color-error);
    margin-bottom: var(--space-4);
  }

  .danger-card {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5);
    border-radius: var(--radius-lg);
    border: var(--border-width) var(--border-style) var(--color-error-200);
    background-color: var(--color-error-50);
  }

  .danger-card__text h3 {
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    color: var(--color-text);
    margin-bottom: var(--space-1);
  }

  .danger-card__text :is(p, li) {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .danger-card__text b {
    font-weight: var(--font-semibold);
    color: var(--color-text);
  }

  .danger-card__note {
    margin-top: var(--space-2);
  }

  .plans {
    margin-top: var(--space-2);
    padding: 0;
    list-style: none;
  }

  .plans__one {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-1) var(--space-4);
    padding-block: var(--space-3);
    border-top: var(--border-width) var(--border-style) var(--color-error-200);
  }

  .plans__way {
    font-weight: var(--font-medium);
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: var(--space-1);
  }

  .plans__way:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .danger-card__form {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .danger-card__field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .field-label {
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-text);
  }

  .field-input {
    padding: var(--space-2) var(--space-3);
    font-size: var(--text-sm);
    border-radius: var(--radius-md);
    border: var(--border-width) var(--border-style) var(--color-border);
    background-color: var(--color-background);
    color: var(--color-text);
    transition: var(--transition-colors);
    width: 100%;
  }

  .field-input:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--focus-offset-inset);
    border-color: var(--color-border-focus);
  }
</style>
