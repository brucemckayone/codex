<!--
  @component PayLine

  The calm line (Codex-4mxee.10.7; home-you round U2, kit/you2.js `line`):
  H's "new since" line (a dot, one sentence, the way to fix it) saying a
  payment did not go through, where people look:

  - For you, under the welcome: every plan of this org's past due;
  - a piece's page, under its title, when the membership is what opens it.

  Inside the org it REPLACES HealthBanner (owner, U2). Its fact is the
  collections' (`usePaymentsDue`, no read of its own); `memberDue` is the
  page's own word that the membership is due (For you's standing, read on
  the server), so the line never waits on the collections for that. Stripe's
  next try fills in from the card read, made once and only while something is
  due; until it answers the line says "while we try again". "Change your
  card" goes to Your membership.
-->
<script lang="ts">
  import { getMembershipCards } from '$lib/remote/subscription.remote';
  import { dueKey, type DuePlan, payLine } from '$lib/membership/payment-due';
  import { usePaymentsDue } from '$lib/membership/payments-due.svelte';

  interface Props {
    orgId: string;
    where: 'foryou' | 'piece';
    /** The page's own word that the membership is due, and its plan's name. */
    memberDue?: { name: string } | null;
  }

  const { orgId, where, memberDue = null }: Props = $props();

  const payments = usePaymentsDue(() => orgId);
  const due = $derived.by((): DuePlan[] => {
    const known = payments.due;
    if (!memberDue || known.some((plan) => plan.kind === 'membership')) return known;
    return [{ kind: 'membership', id: orgId, name: memberDue.name }, ...known];
  });
  const key = $derived(dueKey(due));

  /** Stripe's next try of the one plan due, read once per thing due. */
  let retryAt = $state<string | null>(null);
  let readFor = '';
  $effect(() => {
    const now = key;
    if (!now || now === readFor) return;
    readFor = now;
    retryAt = null;
    const [one] = due;
    if (due.length !== 1 || !one) return;
    getMembershipCards(orgId)
      .then((cards) => {
        if (readFor !== now) return;
        const card = cards.find((c) =>
          one.kind === 'membership' ? c.kind === 'membership' : c.kind === 'course' && c.id === one.id
        );
        retryAt = card?.nextAttempt ?? null;
      })
      .catch(() => {
        // No date: the line says "while we try again".
      });
  });

  const said = $derived(payLine(due, retryAt, where));
</script>

{#each said ? [said] : [] as line (key)}
  <p class="pay-line" data-pay-line={where} data-key={key} role="status">
    <span class="pay-line__dot" aria-hidden="true"></span>
    <span>{line.text} <a class="pay-line__go" href="/membership">{line.go}</a></span>
  </p>
{/each}

<style>
  /* H kit/newsince.css `.ns-line`, kit/you.css `.yu-payline`. */
  .pay-line {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    max-inline-size: 48rem;
    margin: var(--space-4) 0 0;
    color: var(--color-text);
    font-size: var(--text-base);
    line-height: var(--leading-snug);
  }

  .pay-line[data-pay-line='piece'] {
    margin-block-start: var(--space-3);
    font-size: var(--text-sm);
  }

  .pay-line__dot {
    flex: none;
    inline-size: var(--space-2);
    block-size: var(--space-2);
    border-radius: var(--radius-full);
    background: var(--color-interactive);
    transform: translateY(-0.1em);
  }

  .pay-line__go {
    color: var(--color-link);
    font-weight: var(--font-semibold);
    text-decoration: underline;
    text-decoration-thickness: var(--border-width);
    text-underline-offset: 0.2em;
  }

  .pay-line__go:hover {
    text-decoration-thickness: var(--border-width-thick);
  }

  .pay-line__go:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }
</style>
