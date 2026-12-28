# Operations

Running the payment system: environments, webhooks, secrets, the Stripe
Dashboard settings it depends on, local development and testing.

A **gap** marker means the code does not behave this way yet; see
[status.md](status.md).

---

## Environments and Stripe accounts

| Environment | Stripe account | Secrets live in |
|---|---|---|
| **Production** | "Codex sandbox", `acct_1SMY6J7wyGmo4sh6`, **test mode** | GitHub environment `production`, uploaded to the worker at deploy |
| **Local development** | The same sandbox | Each developer's local worker config (never committed) |
| **CI** | Test-mode keys | GitHub Actions secrets used by the testing workflows |

Production deliberately runs on the test-mode sandbox until launch, so nobody
can be charged real money while the site is being tested. At launch it moves to
a live-mode account and every endpoint, Product, Price and portal configuration
is recreated there (see [docs/deployment/production-go-live.md](../deployment/production-go-live.md)).

**The shared sandbox.** Production and local development receive **every**
event from the sandbox, by design. Each environment ignores events about
objects it did not create:

- Every object we create carries `metadata.codex_env` — the worker's
  `ENVIRONMENT` (`production`, `development`, `test`): Customers, Checkout
  Sessions and, through `payment_intent_data` / `subscription_data`, their
  PaymentIntents (whose Charges inherit it) and Subscriptions (whose Invoices
  snapshot it in `parent.subscription_details.metadata`), Connect accounts,
  Products, Prices and transfers.
- `createWebhookHandler` reads the tag before any handler runs and acknowledges
  (200) an event whose object names another environment, writing nothing.
- An **untagged** object is processed. Everything created before tagging began —
  every existing subscription among them — has no tag, and skipping it would
  stop production renewals. Subscription charges, disputes and Connect
  deauthorisations carry none of our metadata, so they are always processed;
  they fail harmlessly on unknown rows.
- Customer resolution by email never adopts another environment's Customer.

Seed scripts clean up Stripe objects across the **whole** sandbox, so a local
seed can archive Prices that production uses — `Codex-1ilxl` (in progress).

## Webhook endpoints (production)

Base URL: `https://ecom-api.revelations.studio`. Each endpoint has its own
signing secret.

| Path | Events | Secret | Handler | Endpoint |
|---|---|---|---|---|
| `/webhooks/stripe/booking` | `checkout.session.completed` | `STRIPE_WEBHOOK_SECRET_BOOKING` | `handleCheckoutCompleted` (payment mode only), through `completeCheckoutSession`, which the success page's `POST /checkout/complete` also runs | `we_1UQ7HY7wyGmo4sh6BYwlrb80` |
| `/webhooks/stripe/payment` | `charge.refunded`, `refund.updated`, `refund.failed` | `STRIPE_WEBHOOK_SECRET_PAYMENT` | `handlePaymentWebhook` | `we_1UQ7HZ7wyGmo4sh6x477bv6C` |
| `/webhooks/stripe/dispute` | `charge.dispute.created`, `.updated`, `.closed`, `.funds_withdrawn`, `.funds_reinstated`, `radar.early_fraud_warning.created` | `STRIPE_WEBHOOK_SECRET_DISPUTE` | `handlePaymentWebhook` | `we_1UQ7Ha7wyGmo4sh6CuTHPE8O` |
| `/webhooks/stripe/subscription` | `checkout.session.completed`, `customer.subscription.updated`, `.deleted`, `.paused`, `.resumed`, `.trial_will_end`, `invoice.payment_succeeded`, `invoice.payment_failed`, `product.updated`, `price.created`, `price.updated`, `customer.updated` | `STRIPE_WEBHOOK_SECRET_SUBSCRIPTION` | `handleSubscriptionWebhook` (subscription mode only); `customer.updated` goes to `handleCustomerWebhook` | `we_1UQ75i7wyGmo4sh6e12nck3K` |
| `/webhooks/stripe/connect` | `account.updated`, `account.application.deauthorized` — **connected-accounts** endpoint | `STRIPE_WEBHOOK_SECRET_CONNECT` | `handleConnectWebhook` | `we_1UQ71a7wyGmo4sh6qjaGNKFW` |

- Both booking and subscription receive `checkout.session.completed`; each
  ignores the other's mode, so a session is processed once.
- The connect endpoint must be created as a **connected accounts** endpoint
  (`connect: true`). A platform-only endpoint never receives creators'
  `account.updated`. The scope cannot be changed after creation.
- There is no customer endpoint. The log-only `/webhooks/stripe/customer` stub
  and `STRIPE_WEBHOOK_SECRET_CUSTOMER` were removed (`Codex-2hxff.24`). A
  Customer deleted in Stripe needs no webhook: checkout clears the stale id and
  retries.
- `customer.updated` rides the subscription endpoint (`Codex-4mxee.10.7`):
  the billing portal's Change card sets only the customer's default card, and
  a plan bought with a card of its own would keep charging the old one. When
  the event shows a new default, each live plan of that customer, at every
  organisation, is moved onto it (`handleCustomerWebhook`,
  `MembershipBillingService.followCustomerCard`). **The endpoint must be
  subscribed to `customer.updated` in the Stripe Dashboard** (an owner step:
  until then the move never runs).
- `/webhooks/stripe/dev` exists for local development only and returns 404 in
  production.

### Webhook error policy

| Response | When |
|---|---|
| 400 | No `stripe-signature` header |
| 401 | The signature does not match the endpoint's secret |
| 501 | The secret or Stripe key is not configured |
| **500** | A **transient** failure: database connection or timeout, Stripe 5xx, rate limit, network error, or a Stripe authentication or permission error (a key or account misconfiguration — redelivery succeeds once it is fixed). Stripe retries (for up to 3 days in live mode). |
| 200 `{ received: true }` | Processed, skipped (wrong mode, another environment, unknown type), or failed **permanently** (bad data, unknown object) |

Errors wrapped as `ServiceError` by a service are classified by their cause,
so a database outage inside a service returns 500. A service never lets a raw
error out: `handleError` wraps it as `InternalServiceError` and keeps the
original on the standard `cause` (never serialised into a response), and
`isTransientError` (`workers/ecom-api/src/utils/error-classification.ts`)
follows the cause chain. A `ServiceError` thrown on purpose (not found,
validation, conflict) has no cause and stays permanent; so does an unrecognised
bug, so a broken handler cannot start a retry storm. Retryable Postgres states
(class `08`, `40001`, `40P01`, `53300`, `57P01`–`57P03`, `57014`) count as
transient by their SQLSTATE, whatever their message says — and any other
SQLSTATE is permanent, whatever its message says (a constraint named after a
timeout must not retry for three days). Drizzle's query error is judged by the
driver error it wraps, never by its message: that is the SQL and its bound
values, user data. The log line names the innermost error and its code, never
the query.

There is no event-id table; safety on redelivery comes from unique keys
(payment intent, ledger rows) and deterministic idempotency keys.

## Secrets and configuration (ecom-api)

| Name | Kind | Notes |
|---|---|---|
| `DATABASE_URL` | secret | |
| `STRIPE_SECRET_KEY` | secret | Also needed by organization-api, which creates tier Products and Prices. The daily bank payout (`Codex-2hxff.29`) needs, on connected accounts, Balance read, Payouts write and Transfers read: list them if ecom-api ever moves to a restricted key |
| `STRIPE_WEBHOOK_SECRET_BOOKING`, `_PAYMENT`, `_DISPUTE`, `_SUBSCRIPTION`, `_CONNECT` | secret | One per endpoint |
| `STRIPE_PORTAL_CONFIGURATION_ID` | secret | The locked billing-portal configuration — `bpc_1UQ9QH7wyGmo4sh6hXwkCS1s` in the sandbox. Optional at boot; without it the billing portal refuses to open. The deploy uploads it only when it is set and is a `bpc_` id; otherwise the run warns (unset) or errors (wrong shape) and keeps the current value (`Codex-2hxff.41`) |
| `ENVIRONMENT` | var | `production` disables the dev webhook route |
| `WEB_APP_URL` | var | Required — agreement emails need it — **gap**: `Codex-2hxff.7` (declared optional) |
| `API_URL` | var | Local development and test only, as one CORS origin. Not declared under `env.production` and not checked at boot: production's browser origins come from `WEB_APP_URL` and the `*.revelations.studio` patterns (`Codex-2hxff.24`) |
| `RATE_LIMIT_STRICT`, `RATE_LIMIT_API` | rate-limit bindings | A route's preset needs its binding, or it fails open |

**Production secrets** are stored only in the GitHub environment `production`
(none at repository level). The deploy workflow uploads them to the worker
(`.github/scripts/upload-worker-secrets.sh`, `wrangler secret bulk`). To change
one without a deploy, set it in **both** places:

```bash
printf '%s' "$VALUE" | gh secret set NAME --env production
cd workers/ecom-api && printf '%s' "$VALUE" | npx wrangler secret put NAME --env production
# must print: Creating the secret for the Worker "ecom-api-production"
```

Never commit a secret or write one into a document.

## Recreating a webhook endpoint

An endpoint's signing secret is only shown when it is created, and its
connected-accounts scope cannot be changed. When a secret is lost or wrong, or
the scope is wrong:

1. Create a new endpoint with the same URL and the events in the table above;
   copy its signing secret from the response.
2. Set the secret in the GitHub `production` environment **and** on the live
   worker (above).
3. Disable the old endpoint and describe it as retired, naming its replacement.
4. Verify a delivery (below). A green response from Stripe's API proves nothing
   about our worker.

All six production endpoints were recreated this way on 2026-10-13, after every
delivery had been failing with 401 because the stored secrets matched none of
them (`Codex-2hxff.27`).

### Verifying delivery

Watch the production worker's log in one terminal:

```bash
npx wrangler tail ecom-api-production --format json
```

The tail prints nothing until a request arrives. Then trigger an event:

- **subscription:** edit the metadata of a test Product in the sandbox
  (`product.updated`);
- **booking, payment, dispute:** these have no harmless real trigger, so sign an
  inert event with the endpoint's secret — Stripe's scheme is HMAC-SHA256 over
  `"<timestamp>.<body>"`:

```js
import { createHmac } from 'node:crypto';
const [path, secret] = process.argv.slice(2);
const t = Math.floor(Date.now() / 1000);
// booking ignores sessions that are not mode 'payment'; payment/dispute log unknown types
const body = JSON.stringify({
  id: `evt_check_${t}`, object: 'event', type: 'codex.signature_check', livemode: false, created: t,
  data: { object: { id: 'cs_check', object: 'checkout.session', mode: 'setup' } },
});
const sig = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
const res = await fetch(`https://ecom-api.revelations.studio/webhooks/stripe/${path}`, {
  method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${sig}` }, body,
});
console.log(path, res.status);
```

Success is a 200 **and** the log line `Webhook signature verified`. Also send one
event signed with a wrong secret and confirm it gets 401, which proves the check
is real.

## Stripe Dashboard settings

These live in Stripe, not in the repository. Check them in every environment,
and again when moving to live mode.

| Area | Setting |
|---|---|
| Webhook endpoints | Exactly the endpoints and events above; connect as a connected-accounts endpoint |
| Billing customer portal | A configuration with cancelling, plan switching, pausing and profile edits **off**: `bpc_1UQ9QH7wyGmo4sh6hXwkCS1s` (created 2026-10-13; deliberately not the account default). Its id goes in `STRIPE_PORTAL_CONFIGURATION_ID`. The account default still allows cancelling, so every portal session passes the id. **Plan switching must stay off:** Prices that are not sold any more stay active at Stripe for those who pay them ([subscriptions.md](subscriptions.md#a-portal-published-from-the-portal-maker)), and switching would offer them |
| Billing → Subscriptions → Manage disputed payments | **Do nothing** (Stripe's default). Our dispute webhook pauses billing while a chargeback is open and cancels on a loss; if Stripe cancelled on a dispute instead, a won dispute could not restore the subscription ([subscription-disputes.md](subscription-disputes.md)) |
| Billing → Subscriptions and emails → Manage failed payments | The retry schedule Stripe follows while a subscriber is `past_due`, with "If all retries for a payment fail" set to **cancel the subscription**, so access ends when retries run out (owner decision P-3). `past_due` keeps access, so "leave as past-due" would keep it for ever. Found set to "leave as past-due" on 2026-10-20; the owner set it to "cancel the subscription" the same day. Check each test-mode account matches |
| Connect Express Dashboard features | Creators can change their payout bank account (Stripe's default) but **not** their payout schedule: payout-schedule editing, self-serve manual payouts and Instant Payouts all **off** (owner decision "Bank account only"; `Codex-2hxff.29`). No API can check these: after changing them, log in to one test Express account and look. The schedule itself is set per account by our code: manual payouts, paid by the daily bank payout job 14 days after each sale, with bank debit off ([Payout timing](connect-and-payouts.md#payout-timing)). Editing either on an account in the Stripe Dashboard takes it off the daily payout, with an alert: [heal](#payout-schedule-backfill) |
| Connect branding | Platform name and icon shown during onboarding and in the Express Dashboard |

If a creator cannot pass Stripe's check when changing bank details, the platform
can generate an external-account update code from the connected account's page
(live mode only; the platform takes on liability for the change).

### Prices made by the portal maker

A Product or Price made by a publish from the portal maker carries
`codex_organization_id`, `codex_course_id`, `codex_type` and
`codex_portal_draft` (the course and the number of the draft), besides the
environment's tag. The plan's row names the ones that are sold; any other is
left from an earlier price, or from a publish that failed after it was made, and
harms nothing. Without `STRIPE_SECRET_KEY` a publish that would set another
price is refused. A local or preview stack that holds a key makes real objects
in that account: don't publish a price from one that isn't meant for it.

## Scheduled jobs

| Job | Worker | Schedule | Environment |
|---|---|---|---|
| Payouts sweep | ecom-api | `0 * * * *` | Production only |
| Agreement review reminders | notifications-api | `0 8 * * *` | Production only |
| Fee notices (the daily fee step, after the agreement and money sweeps) | notifications-api | `0 8 * * *` | Production only |

Both run at minute `0` so they share one database wake
([why](connect-and-payouts.md#releasing-pending-money)). The daily bank payout
(`Codex-2hxff.29`) is not a cron of its own: it is the payouts sweep's run whose
London hour is 8, last in that wake. The price-move step (`Codex-2hxff.86`)
rides the same sweep, on every run but that one
([held price moves](#held-price-moves)). So does what is left of a space that is
closing ([closing-a-space.md](closing-a-space.md#when-it-stops-halfway)).

## Changing fees

Fees change only through admin-api's `/api/admin/fees/*` routes
([Fees and splits](fees-and-splits.md#changing-fees)). **Never edit
`fee_changes`, `fee_config_versions`, `fee_change_notices` or the old
`fee_config_*` tables with SQL**, not even to fix a typo: a SQL edit skips the
notice a rise owes the people it pays less, breaks the dated history a replayed
invoice is split by, and is not in the audit log. To undo a waiting rise, save
the old value again (or `POST /api/admin/fees/changes/:changeId/cancel`):
everyone its email told, or may have told, is emailed that it's off (an email
with no answer, or one a run was still sending, counts:
[told, or may have been](fees-and-splits.md#notice-of-a-change)).

**After saving a rise.** The answer's `change` has `kind: 'rise'` and
`effectiveFrom: null`: it waits. The next 08:00 run (UTC) makes its list and
emails everyone it pays less. The date is set the first morning nobody on the
list is still waiting, to the first UK midnight at least 30 days after the last
of them was told. Until then, Admin › Queue › Fee notices shows the rise's
card (what moves, who is told, the earliest date) and each person whose email
didn't go through.

**Each morning.** notifications-api logs `fee step completed` with the counts
(lists made, sent, failed, unknown, joiners, dated). When someone needs a
person, it raises one error alert, `fee step: people not yet told about a fee
rise`, naming up to 50 notice and user ids; the queue is the lasting record,
so a missed alert loses nothing. A send that failed outright (refused, skipped,
no address) is named at once, and tried again the next morning. One with no
answer (a 5xx, a timeout) may have gone, so the next run first looks in
`email_audit_logs` and only sends again if nothing there shows it sent: a
`success` row, not a `pending` one an earlier run left, whose outcome never
came (owner, 2026-11-09; `emailLogShowsSent`). It is named only
after three such mornings, or at once when its rise starts within three days,
since the mornings themselves usually mend it. A follow-up email
(made smaller, cancelled) holds nothing: it is dropped after three failed
mornings with a warning, and never reaches the queue.

**An edit stuck open.** The step waits at most 5 s for a lock an edit of a
rise holds (a cut, a cancel, a save at its level). Past that, the part is put
off to the next morning with a warning: the change's list, its joiners, its
date, or the level's old fee row. `deferred` in `fee step completed` counts
them. One that comes back morning after morning means an edit is stuck. A
rise whose joiners were put off, or whose joiners step failed, is not dated
that morning. That step puts anyone set aside and affected again back on the
list, and the next morning dates the rise counting them.

**Joiners on a rise that starts before the next run** would be charged before
the next morning could tell them. So whenever their joiners step doesn't run
for such a rise, the step raises an error alert. That happens if the step is
put off past the wait, fails for that rise, or fails as a whole (it then reads
which rises start before the next run). Every such alert ends `tell anyone it
now affects by hand. See Admin › Queue › Fee notices`, and names the change
and its start date. If the step fails as a whole and that read fails too, one
`fee step part failed` error for the joiners part ends with the same words,
so an alert on them always fires. Tell anyone the rise now affects by hand.

**Told another way.** If support reaches someone another way (the phone,
their other address), they press Told another way on that row and say how in
the note. That counts as the person's notice from then. The mark never sets
the date. When they were the last person the rise waited for, the answer says
nobody is waiting, and the next 08:00 run dates the rise, after its joiners
step: that step puts anyone set aside and affected again back on the list,
who would otherwise be told with less than 30 days. The date counts from the
last person told either way, so it is the same as if it had been set at the
mark. A second press answers 409 `FEE_NOTICE_ALREADY_TOLD`, which
the page reads as done; a rise cancelled meanwhile answers 409
`FEE_CHANGE_NOT_WAITING`. A joiner's row is tagged Joined later: it never
holds the date, but they still need telling.

**If a rise must start later or not at all**, cancel it and save it again
later. Nothing moves a date earlier: the 30 days count from the last person
told.

**Rollback.** Migration `0123` stays if the workers roll back. The old
workers read the old `fee_config_*` rows. Every admin save keeps them at the
values in force then, and the 08:00 fee step writes a dated rise into them on
the morning it starts, so sales keep the right fee. Before rolling back,
check that they agree (R14 in [the release checklist](release-checklist.md)):
a level whose rise started since midnight disagrees until the 08:00 run. The
fee step and the queue tab stop until the roll forward, so a waiting rise
never starts, and one whose date falls in the rollback starts only at the
roll forward. Don't change fees while rolled back: the old routes write only
the old tables, and the new resolver never sees those writes. Save them again
through the new route after rolling forward.

## Held price moves

A new tier or course-plan price emails every subscriber first, and moves each
one only after their own email is accepted; their 30 days count from it.
ecom-api's hourly run does this, up to 1,125 people a run, skipping the 08:00
London run, which belongs to the bank payout ([Subscriptions](subscriptions.md)).
Admin › Queue › Price moves (`Codex-2hxff.85`) lists the people it couldn't
move. The record is the source of truth, not the alerts: the run names at most
50 people per run in its alert lines.

**Held.** After three hourly tries, a person is held, listed with why, and kept
on their old price. Each row has one action:

- **Retry**, when no email went through (refused, skipped, no address, or no
  record that it went). Fix the cause first, for example the address on their
  account. The next run emails them again, with three fresh tries, and their
  move is scheduled 30 days after the new email.
- **Retry the move**, when the email went through and Stripe then refused the
  move or never answered. The next run asks Stripe again for the date they
  were told, or their next renewal if that date has passed (later than told,
  never earlier), and sends no second email.

Both are database writes for the next run: admin-api can't send email or
change a subscription. The answer gives that run (`nextRunAt`: the next top of
the hour, or the one after when that is the 08:00 London run), and the row
shows Queued until the run finishes with it, so come back after it. A support
retry gets three tries of its own; a row the run holds again says who retried
it.

**Close…** takes a row off the list without a retry, as moved by hand (told,
then changed in Stripe) or not needed (cancelled, refunded or replaced), with a
note. Closing moves nobody. Move someone by hand only once they have been told
the new price and the date.

**409 `PRICE_MOVE_NOT_HELD`** means there is nothing to retry or close, and
`details.reason` says why:

- `superseded`: a newer price for the plan replaced this one, and they are
  emailed about that instead;
- `moved`: the run got there first;
- `skipped`: the run set it aside (they are moving to another plan, for
  example);
- `subscription_ended`: Retry only; close it as not needed;
- `resolved`: it is closed already;
- `queued`: it is already queued, which is also what a second press after a
  lost answer gets;
- `in_progress`: the run is still working on it, and it was never held.

**A stopped price change.** If every email in a change's first batch is
refused with a 4xx (a missing template, a bad worker secret), the run stops the
whole change with one alert, and nobody is emailed or moved. The queue shows
one card for it, with the cause and the error id that joins the alert line.
Fix the cause, then press Restart: the next run sets the change running again
and carries on where it stopped. A Restart pressed before a later stop doesn't
count, so press it again. A change that isn't stopped answers 409
`PRICE_CHANGE_NOT_STOPPED`.

**The badge** counts held people not closed, and stopped changes nobody has
restarted. A Retry or a Restart takes its row off the badge at once; the list
keeps it, queued, until the run takes it.

**Waiting for a chargeback** (owner D1, `Codex-2hxff.70`). A queued row whose
member has an open chargeback on that subscription (`disputed_at`) waits for it:
the run moves it a day on each time, sends no email and writes nothing at
Stripe, so a queued time that keeps moving is expected. A held one would wait
the same way once retried. Both say so (`waitsForDispute`); an ended
subscription's or a closed row doesn't. Nothing needs doing: once the
chargeback ends, the next run treats them as anyone else.

## Customer credit on a subscription invoice

Each member has one Stripe customer across every organisation, so credit on
its balance pays their next bill in any org. A bill credit paid raises
"Customer credit paid a subscription invoice …"
([subscriptions.md](subscriptions.md#renewals), `Codex-2hxff.97`). When that
bill belonged to a duplicate we cancelled, a second alert follows:

| Alert | What it means | What to do |
|---|---|---|
| Customer credit paid a cancelled subscription's invoice (a duplicate, or an old one revived beside a newer one): only the card part was refunded, and support must pay the member back outside Stripe | A duplicate subscription, or an old one revived beside a newer one (`cause`), was cancelled and its card charge refunded (`cardRefundedCents`, 0 when the credit paid it all). The `creditNotReturnedCents` of credit that paid the invoice was not given back (`Codex-2hxff.98`). It names `invoiceId`, `stripeSubscriptionId`, `subscriptionId`, `organizationId`, `userId` and `kind`, once per invoice (`codex_credit_not_returned` on the invoice) | Pay the member `creditNotReturnedCents` outside Stripe, by bank transfer for example, as for a buyer refunded another way; the platform bears it (owner decision 2026-11-09). **Never add it back as Stripe balance credit**: their one customer would spend it on their next bill in any org, and that bill's creator would be paid nothing |

## A blocked payment's chargeback lost short: "Paid another way"

A blocked payment (a duplicate, or a blocked sale of an item no longer
available) is owed back in full. If its chargeback is LOST for less than the
payment, the bank returned only part, and Stripe won't refund a charged-back
payment, so nothing in our app can refund the rest (owner D59, D60;
[purchases.md](purchases.md)). Support pays it another way and records it on
the charge page (owner D61):

| Alert | What it means | What to do |
|---|---|---|
| A lost chargeback refunded only part of a blocked payment: pay the rest another way, then mark it paid on the support charge page | Logged once, at the loss: `purchaseId`, `stripePaymentIntentId`, `stripeDisputeId`, `kind` (`duplicate` or `unavailable`), `owedCents` (what is still owed, in pence) and `currency`. Nothing was refunded | Search the PaymentIntent in Support › Refunds and open the charge: it says "£X is still owed to the buyer" in place of the refund form. Pay the buyer `owedCents` another way (a bank transfer, for example). **Only then** press "Mark as paid another way" and confirm |
| Blocked payments a lost chargeback refunded only in part: pay the rest another way, then mark it paid on the support charge page | The hourly owed-refund sweep's report of every such payment still owed something, marked before or not (owner D66: a refund that counted at a mark can fail later), newest first, up to the sweep's limit, each under `owed` with the ids, `kind`, `owedCents` and `currency`; `total` is how many there are in all, so a tail past the limit shows. It repeats every hour while each is owed. Each stage is checked on its own: one that can't be read logs "Could not check for blocked payments a lost chargeback left short" with its `stage`, and the other still runs | As above, for each one listed. A payment stops being listed once marks or refunds that count make the buyer whole |
| Blocked payments owed again after a late win: pay it another way, then mark it paid on the support charge page | The same report's second line (owner D63): a payment marked paid another way whose chargeback was then won late, so the bank took the chargeback back from the buyer, and the late win made no refund (D62). Newest late win first, the same fields and `total`. It repeats every hour while each is owed | Open the charge: it says "£X is owed to the buyer again" and how that adds up. Pay `owedCents` another way, **then** press "Mark as paid another way" again and confirm. A payment stops being listed once marks or refunds that count make the buyer whole |

"Mark as paid another way" (`POST /api/admin/support/charges/:chargeId/paid-another-way`,
platform owner only, the `strict` rate limit) sends nothing to Stripe or the
buyer. The body names the dispute, the amount the page showed, the `stage`
(`short`, the default, or `owed_again`) and what was paid another way so far
(`expectedPaidAnotherWayCents`, null before the first mark). Each mark ADDS
what is owed to `paid_another_way_cents` (owner D66), so the column is
everything paid another way. The first sets the lost dispute's
`refunded_outside_stripe_at` ([below](#late-wins)): the hourly report leaves
the payment out while nothing more is owed, the charge can never be refunded
through Stripe again, and the charge card reads "{paid} · {lost} back through
the lost chargeback · {total} paid another way ({date})". If a refund that
counted at the mark fails later, more is owed: the charge page and the report
show it again, and a mark at the same stage adds it, keeping the stage's
first date (D71; the dialog says "This adds £X to the £Y already marked").
Who marked it, and what it added, is logged at info ("A short lost chargeback
was marked paid another way", with `stage`, `owedCents`, `paidBeforeCents`
and `markedByUserId`); there is no note. A repeat with nothing owed answers
`alreadyMarked: true` with the stage's date and changes nothing, so Try again
after a lost answer is safe, and it holds even once a refund has come to
stand since. It refuses with 412 `SHORT_LOSS_CHANGED` when the dispute, the
stage, the amount or what was paid another way is not what the page showed
(the page reloads), so a retry never adds twice, and 422
`NOT_OWED_AFTER_LOSS` when nothing is owed: `reason` `no_lost_dispute`
(decided again since), `not_blocked` (a sale lost short keeps the bank's
decision) or `not_short`. There is no undo on the screen: a mark made by
mistake is cleared by hand, with the owner's OK, by setting the dispute's
`paid_another_way_cents` and `refunded_outside_stripe_at` back to NULL
(`late_win_refunded_outside_stripe_at` first, for a second-stage mark: a
CHECK holds it to the amount), or by lowering the amount by what it added.

**One debt, one surface (owner D66, D67).** A blocked payment's failed
refund and its short loss are one debt, shown in one place. While the
payment's chargeback is open, its failed refund stays in Support › Queue ›
Failed refunds, counted in the tab and the badge (D72), as "Waiting for the
chargeback" with no settle: Stripe won't refund it meanwhile, and the bank's
decision changes what is owed. Won in time, the settle comes back. While a
stage carries the debt, the failed refund leaves the queue and both counts,
and what is still owed is the charge page's alone, counted by the sum below:
the chargeback stands lost, or it was won late after a first mark and the
late win made no refund (`owed_again`). One rule decides both, the queue's
hide and the charge page's stages (`chargebackCarriesRefund`, review r7), so
the debt is always in exactly one place. A late win with no mark, or one
whose own refund was made, carries nothing: the chargeback no longer
overlaps any refund, so a refund that fails after it is back in the queue,
its own amount being what is owed, and is settled there as any other. A
late win's own failed refund is not this rule either: it stays in the
queue. The refund is the chargeback's by its charge, the key the sum counts
by too. A settle of one anyway (a page loaded earlier, a
second tab) is refused with 422 `REFUND_DECIDED_BY_CHARGEBACK`, `reason`
`chargeback_open` or `chargeback_lost`, and the notice links to the charge.
Nothing is written to the refund: settled or not, a failed refund counts for
nothing in the sum, so don't pay its amount.

**A refund of everything owed covers what it included (owner D73-D75;
review r8).** Three refunds are asked for what a payment still owes, by the
one count below (review r10): the late win's (D69, made, or found at
Stripe after an earlier run's answer was lost), its "none" (nothing is
owed), a blocked payment's own refund, at checkout and in
the hourly sweep, which no longer asks for Stripe's remainder, and support's
refund on the charge page of all that's left of a purchase's charge (a part
refund covers nothing). A
failed refund that counted nothing when that amount was worked out was paid
by it. So the platform settles it `covered_by_refund`, naming that refund
(`refunds.covered_by_refund_id`, migration `0132`; for "none", as for any
payment that owes nothing, below). It leaves Failed refunds and both counts for good. The
charge page's Refunds card shows it as "Covered", with "Included in refund
re_… (£X), so nothing more is owed for it." (D74). Nothing else shows it
(D75), and a settle from a page loaded earlier gets the "already settled"
notice. It counts for nothing, since the refund that covered it counts, and
its clawback stands, so the creators pay once. A refund that fails AFTER
the covering refund is owed, in the queue, at its own amount. A covering
refund that itself fails stays in the queue at its own amount, which
includes what it covered, and what it covered stays covered.

**The set travels with the refund (review r9).** Each of those refunds
records the failed refunds it includes in its Stripe metadata
(`codex_covers`, the set fixed when its amount was worked out), so a later
pass covers exactly that set: a resubmit of support's refund (a replay), the
late win taking up its own refund made by an earlier run, and the sync of
the charge's refunds that every `charge.refunded` event runs. So a request
that died after Stripe made the refund is covered even if nobody resubmits.
The same idempotency key asked again with another set (a refund failed in
between) is refused by Stripe, and the refund the key made answers, with its
first set. A refund named there that was made after the covering refund is
never covered by it. Each writer reads the set together with what its amount
subtracts (review r11): support's refund of all that's left reads both from
one snapshot of our record before Stripe's list, and the blocked payment's
and the late win's in one statement. Each syncs the charge's refunds from
Stripe first (review r12), so a refund Stripe has failed whose event isn't
handled yet is in the set; support's syncs again once its refund is made, so
the refund counts at once. If the first sync fails, no refund is made and the
page says it couldn't be sent; if the second fails, the refund stands and
"Support's refund was made, but our record of the charge's refunds could not
be synced after it…" is logged at error with the ids (the `charge.refunded`
event syncs it again). So a refund that fails afterwards is
owed in Failed refunds, or paid and then covered once nothing is owed, never
covered unpaid; and a refund of the set settled elsewhere afterwards is
always the alert below.

**A payment that owes nothing (owner D81, D85).** After that sync, at the
late win's "none", at a blocked payment's own refund with nothing to ask, and
in the hourly sweep, a failed refund still open on a payment whose one count
is £0 is covered, everything read again under the charge's refunds lock. It
names the newest STANDING refund on the charge; with none standing, the
newest failed refund settled refunded elsewhere, whose amount the buyer got
back another way (D85), and the Refunds card's "Included in refund re_…"
line names that refund as it names any other. Each cover is alerted at error
(below), once: it is a missed cover, or a refund made outside our code, such
as a full refund in Stripe's Dashboard. While any chargeback on the charge
stands lost or is owed again, a blocked payment's or not, the bank paid the
buyer what that stage carries, so no refund can be named and the failed
refunds are left alone: a blocked payment's debt is that stage's, and an
ordinary sale's is Codex-1j7fs's. The hourly step takes the payments with
the oldest open failure first, only those with a refund that counts to name,
each under its own lock, given up after 5 s. The £0 settle refusal (D80)
stays for a page loaded earlier.

Two refusals keep a settle from paying the buyer a second time (review r8).
While the payment's own refund of everything owed is still being made, a
settle of a refund on its charge is refused with 422
`REFUND_AWAITS_PAYMENT_REFUND`: `late_win` while a late win on the charge is
being undone, `blocked_refund` while a blocked payment is still owed its own
refund. The queue lists the second, counted in the tab and the badge as D72's
are, with no settle: "Waiting for the payment's refund", and "The payment's
own refund includes this. If Stripe won't make it, support is alerted to
refund the payment by hand." (D79). That refund includes it. A late win's
refund in flight shows no badge, only the refusal: "This refund is waiting
for the late win's refund to finish, so nothing was settled." (for
`blocked_refund`, "This refund is waiting for the payment's own refund,
which includes it, so nothing was settled."). And a
refunded-elsewhere settle that would pay back more than was paid (the refunds
that count, this one, what was paid another way and a lost chargeback) is
refused with 412 `SETTLE_EXCEEDS_PAID`, naming what can still be paid back:
"Only £X more can be paid back on this payment, so this wasn't settled.
Refund £X on the charge page; that settles this one.", with "Open the
charge" (D78). With nothing left (£0, as for the second of two settles at
once), it is one sentence with the same link and no refund to make:
"Everything paid on this payment has already been paid back, so this wasn't
settled." (D80). Each settle locks
every refund of its charge first, as a cover does, so two settles of one
charge at once can't both pass. A refund of no purchase (a subscription's) is
not checked. The alerts, each at error with an errorId and the ids. Those
about the same rows carry the same errorId every time they are met (review
r10), so a repeat is one incident, never a new one:

- "A refund of everything owed included a failed refund that support settled
  before it was recorded, so the buyer was refunded twice for it, or its
  creators re-paid: recover it by hand". The accepted residual: a failed
  refund settled while support's refund of all that's left was at Stripe
  (two people on one charge at once). The late win's and the blocked
  payment's own refunds can't meet it, since a settle waits for them. The
  covering refund (`coveringRefundId`) included it (`refundId`, with its
  `resolution`), so the buyer has that money twice, or, settled "Re-pay
  payees", its creators were re-paid for money the buyer got back. One line
  per refund, said at error on every pass that meets it, whenever it was
  settled: the request that made the covering refund, and each later sync
  of the charge, which re-reads the refund's set (review r11). All of them
  carry one errorId per covering refund and refund: one incident. A refund
  of the set covered by ANOTHER refund is logged at info instead ("…another
  refund covered first, so nothing was paid twice"). With the owner, recover
  the overpayment from the buyer or account for it, per refund.
- "Late win: its refund and the refunds that count pay back more than the
  payment, so the buyer was refunded twice: recover it by hand". Found when
  that late-win refund is taken up: a settle landed in the gap, or the
  refund was asked before review r10 for an amount that left out another
  chargeback on the charge. `overpaidCents` is how much, by the one count
  (the refunds that count, what was paid another way, and every chargeback
  while lost, beyond what was paid). Recover it with the owner, as above.
  When refunds of its set settled refunded elsewhere account for it (the
  alert above, already said), it is logged at info under that alert's
  errorId instead, so one double payment is one incident to recover; its
  own errorId is the late-win refund's, so a re-run joins it.
- "Failed refunds were open on a payment that owes nothing, so the newest
  standing refund covered them: a cover was missed, or a refund was made
  outside our code (such as a full refund in Stripe's Dashboard)" (owner
  D81). After a sync of a charge's refunds (`source: refunds_sync`: the
  refund event, a replay of support's refund, Stripe's "already refunded"
  answer), at the late win's "none" (`late_win_none`), at a blocked payment's
  own refund with nothing to ask (`blocked_refund`), or in the hourly sweep
  (`hourly_backstop`), a payment whose one count is £0 still had failed
  refunds open, so each was covered by the newest standing refund
  (`coveringRefundId`; `coveredRefundIds`). Nothing is owed and nothing
  needs settling. Find out why the cover was missed. Two causes are
  expected: a refund made in the Dashboard, and a race in support's own
  refund on the charge page, when a refund fails at Stripe between the sync
  support's request starts with and its read of Stripe's list (review r12):
  support's refund then paid it, and the sync after it covers it here,
  `source: refunds_sync`. Tell that one by its covering refund: open
  `coveringRefundId` in Stripe, and support's own refund carries
  `codex_support_key` in its metadata (and `codex_requested_by`, who asked).
  Anything else is a defect to file. A charge with any chargeback standing
  lost or owed again is never covered this way.
- "Failed refunds were open on a payment that owes nothing and no refund
  stands on its charge, so the newest failed refund settled refunded
  elsewhere covered them: a cover was missed, or a refund was made outside
  our code" (owner D85). As above, but no refund stands, so the newest
  refund that counts, one support settled refunded elsewhere, covers them:
  typically a refund of the whole payment made outside our code failed and
  was settled while an older failure was open. Nothing is owed and nothing
  needs settling; the charge page shows each as "Covered" by that refund.
  Find out why, as above.
- "Failed refunds are open on a payment that owes nothing, and no refund on
  its charge counts to cover them (all it has back was paid another way or
  by a chargeback), so they stay in Failed refunds: check the charge on the
  support page". As above, but no refund counts at all, so there is none to
  name. No code path reaches it (what is paid another way is only written at
  a chargeback stage, which leaves the failed refunds alone): it means a
  row edited by hand or one from before these rules. Nothing is owed for
  `failedRefundIds`: a settle is refused (412, nothing more can be paid
  back). Leave them, and tell engineering with the ids. The hourly sweep
  never selects such a payment, so it repeats only when the charge's
  refunds are synced again, with the same errorId.
- "Could not cover the failed refunds of payments that owe nothing (a lock
  held elsewhere, or an error); the next sweep tries them again". Once per
  hourly run, with `count` and, for each payment, its ids, the database
  error `code`, `lockTimeout` (true for a lock given up, 55P03) and the
  driver's `reason`, never the failed query's text. One held lock
  is given up after 5 s, and the rest of the batch goes on. Nothing to do
  unless the same payment comes back run after run: then check its charge
  for a transaction left open.
- "A blocked payment was refunded with no refund of ours to name, and failed
  refunds are still open after its charge's refunds were synced: check them
  on the support charge page before settling any". Stripe answered that the
  charge was already refunded in full, the sync covered what it could, and
  something owed moved meanwhile (a refund failed between Stripe's answer and
  the sync). Settle only what the charge page shows still owed.
- "A charge was refunded in full while support's refund was asked for, and
  failed refunds are still open after its refunds were synced, so which ones
  that refund paid can't be told: check them on the charge page before
  settling any". Support's twin of the one above.
- "A refund of everything owed includes more failed refunds than its Stripe
  metadata can name, so only this request can cover them: if it fails after
  Stripe makes the refund, they are covered later by the newest refund that
  counts instead". At creation, with `coveredRefundIds`. Nothing to do unless
  the request then fails, when the D81 alert above follows.
- "A refund of everything owed names failed refunds it can't have included
  (another payment's, or made after it), so they were not covered: check its
  metadata in Stripe". Its `codex_covers` metadata was edited in the
  Dashboard, or names another payment's refunds. Nothing was written for
  `unknownRefundIds` or `notIncludedRefundIds`.

**Owed again (owner D63, D64).** If the chargeback is later won after all, the
bank takes it back from the buyer, and the late win refunds nothing on a
marked charge ([the alert below](#late-wins), D62), so the buyer is owed
again. The charge page and the hourly report's second line say so until
support pays it another way and marks it a second time, with the same action
and dialog (`stage: 'owed_again'`), which adds what it paid and writes the
dispute's `late_win_refunded_outside_stripe_at`; the charge card then reads
"{paid} · {total} paid another way ({first date}, {second date})": one total,
since the split isn't stored (D68). What is owed, at either stage, is one
sum, read from the stored rows (no dates are compared):

    owed = paid − refunds that count on the charge (standing: pending,
           requires_action, succeeded; or failed and settled refunded
           elsewhere) − paid_another_way_cents − the chargeback while it stands lost

The refunds are the charge's, linked to the purchase or not, and the
purchase's own; never through the payout slices, which a blocked payment
doesn't have. A payment can be disputed more than once (owner D82), so what
was paid another way and the chargebacks while lost are summed over every
dispute on the charge (`owedOnPayment`), and Short losses (the charge page
and the hourly report) list the payment once, on its newest dispute at a
debt stage, where a mark goes; the lost amount the page shows is every lost
chargeback's. The same sum is what support's 412 says can still be paid
back, and what a blocked payment's own refund and the late win's ask. So £15.00 paid, the £10.00 chargeback lost and £5.00 paid
another way is £10.00 owed again after the late win; a £3.00 refund standing
through Stripe makes it £7.00, and so does a failed £3.00 refund support
settled as refunded elsewhere; a refund that counted at a mark and then
failed no longer counts, so what is owed rises by it.

## Late wins

A chargeback lost and then decided for us after all (a "late win",
`Codex-2hxff.70`) is undone automatically: the buyer gets the item back (unless
they bought it again, the payment was a duplicate, refunds still cover it, or
another chargeback holds it), the creators are paid back by new payouts, a
buyer who bought it again has their first payment refunded, a duplicate
payment is refunded (owner, "Refund it"), and a buyer whose access came back
is emailed once. A subscription the loss cancelled stays ended
and its subscriber isn't emailed. The webhook does it when Stripe's event
arrives; the hourly reconcile catches one whose events were missed, from
Stripe's events of the last 4 days and, on every run but the 08:00 London one,
by re-checking our lost chargebacks of the last 12 months
([dispute record](dispute-record.md)).

**On the charge page.** The chargeback row says when it was lost and when it
was won (`lostOn`, `lateWonOn`), and its history lines say the loss date and
each step's kind. While the creators are being paid back (`settling`: won, its
outcome not yet applied, a normal win's included), refunds are refused with 422
`CHARGEBACK_SETTLING`, "This payment's chargeback was decided for us, and the
creators are still being paid back. Refunds wait until that finishes; a step
that fails is retried every hour.", on the form, the preview and the route
alike. It promises no time, since a refund Stripe won't make outlasts any
(review cycle 1, M3). It usually lasts seconds; about an hour
while a step is retried. That includes the wait for the late win's own refund
while it is pending at Stripe, which only the next hourly run finishes. Until
then a `refund.updated` or `charge.refunded` for that refund is answered 500,
so Stripe redelivers it, and logged as a warning with no `errorId`, not an
error (`WinSettlingError`): "A refund's clawback waits for a won chargeback on
its charge to settle; Stripe redelivers the event" (`chargeId`, `disputeId`,
`eventType`, `eventId`). That is expected. A refund Stripe won't make holds it
until support settles it (below).

**No 14-day limit** (owner Q7, "Lift the limit for it"). A late-won payment
stays refundable from the charge page whenever the buyer asks, and the refund
is taken back from the creators like any other. Nothing about it is automatic.
The charge's refund window says so with `liftedByLateWin`: `isOpen` is true,
and `closesAt` keeps the 14-day date, which has passed. Anything that reads
`isOpen` or `closesAt` must allow for it.

**Refunded outside Stripe** (owner decision 2026-11-08, "Block it in code"). A
charge whose buyer was refunded outside Stripe has `refunded_outside_stripe_at`
set, and is never refunded through Stripe again. Four things set it:

- a charge settled by hand
  ([below](#settling-a-late-win-refund-stripe-wont-make));
- the late win's own failed refund settled in Failed refunds as refunded
  elsewhere, unless the charge's SUCCEEDED Stripe refunds already cover it
  (support refunded it again through Stripe first). Without the mark the
  charge would have stayed refundable for good, since Stripe doesn't count the
  failed refund and the late win lifts the 14-day window. That is owner
  decision 5's rule, applied in review cycle 2, and kept now that the settled
  refund counts as refunded too (below; Codex-3xnta). A re-refund still pending doesn't count, so
  the charge is marked: if it then fails, the charge is already blocked; if it
  succeeds, the buyer was refunded once, through Stripe, yet the charge reads
  "refunded outside Stripe". The charge card's amount line says so, and so does
  the form's block, which shows "Refunded outside Stripe on {date}. Don't
  refund this charge here." in place of "Nothing is left to refund on this
  charge." (`refundBlockOf` puts it first). No money is at stake: nothing is
  left to refund either way;
- by hand, with the owner's OK, for a buyer refunded another way that the
  settle never saw: a canceled late-win refund (below), or one settled while
  rolled back
  ([R19 (b)](release-checklist.md#r19--before-any-workers-rollback-late-wins-still-being-undone));
- support's "Mark as paid another way" on a blocked payment whose chargeback
  was lost short
  ([above](#a-blocked-payments-chargeback-lost-short-paid-another-way); owner
  D61), on the lost dispute. The card's amount line then keeps the split.

No date is ever overwritten. The runbook step runs only on a charge with no
refund recorded, so it never meets a set date, and the other three guard with
`refunded_outside_stripe_at IS NULL`. The form shows the block; the preview
and the route refuse it with 422 `REFUNDED_OUTSIDE_STRIPE`, whatever the window
says, and nothing lifts its window. The detail's `refundable.blocked` is
`refunded_outside_stripe`, with `refundedOutsideStripeOn`, and the charge
card's amount reads "refunded outside Stripe on {date}", since Stripe lists no
standing refund for it.

**Refunded elsewhere counts as refunded** (owner decision 2026-11-09, "Count
it as refunded"; Codex-3xnta). Any failed refund support settles in Failed
refunds as refunded elsewhere, a late win's or not, counts against its charge
as if it had succeeded: in the charge page's refunded figure and what the form
offers ("All that's left"), in the refund preview's cap, in the refund route's
cap (read again in its re-check, so a settle after the page loaded counts),
and in the search's refunded figure. The charge page's refunds list reads it
"Refunded another way", not "Failed". It also comes off the admin revenue
figures (`taken`) and the studio Sales "Refunds" tile, by the same rule
(`countsAgainstCharge`, `@codex/purchase`). What is left stays refundable
within the 14-day window. The preview's access line still counts Stripe's
refunds only: the refund webhook decides access from Stripe's list, where the
settled refund stays failed. Each refund counts once, since only a failed
refund holds a resolution (`check_refunds_resolution`), a failed refund is
final at Stripe and in our record, and the charge page skips a recorded row
Stripe's list shows standing. On a late win's own refund the charge is
blocked anyway (above), so the count changes nothing there. If support
refunded it again through Stripe first, both refunds count, so every figure is
capped at the charge: the page reads it refunded in full, never more.

**Alerts** (ids, codes and counts only; Q6). A late win that works logs
"Late win: loss undone" at info and alerts nobody. Each of these is an error
with an `errorId`, unless it says otherwise:

| Alert | What it means | What to do |
|---|---|---|
| Late win: Stripe refused the refund of a payment the buyer made twice… / Late win: a payment the buyer made twice (bought again, or a duplicate) could not be refunded… | The late win's refund of a first payment (a buyer who bought it again) or of a duplicate payment wasn't made. "Refused": Stripe refused the request itself (`stripeType` `StripeInvalidRequestError`). "Could not be refunded": anything else, such as an outage, a rate limit or a key without refund rights. `stripeCode`, `stripeType` and `stripeStatusCode` say which; each is empty when Stripe gave none. Nothing is marked, the creators' pay-back stays held, and it is retried: on each of Stripe's redeliveries, then every hour, one alert per try. Stripe replays an answer for 24 hours under the same idempotency key, so a cause that clears (a low balance, a fixed key) is only tried again a day after the first answer | Read the three fields. A "could not be refunded" usually clears by itself once the outage passes or the key is fixed. One Stripe will never make: settle it by hand ([below](#settling-a-late-win-refund-stripe-wont-make)). **Never refund the buyer another way first** |
| Late win: the refund of the payment failed at Stripe, so the buyer was not refunded; it is in Failed refunds | The late win's refund was made, but Stripe reports it `failed` (`refundId`, `status`). The late win counts as settled and its outcome is marked. As with any failed refund, its clawback stands: the creators gave the first payment back off their held re-pay rows. The buyer has not been refunded | Refund it again through Stripe on the charge page, for all that's left: that refund covers it, so it leaves Failed refunds as "Covered" and there is nothing to settle (review r8). Or refund the buyer another way and settle it in Failed refunds as refunded elsewhere. Never both: a settle once a Stripe refund has paid it is refused (412 `SETTLE_EXCEEDS_PAID`, with what can still be paid back), and a part refund through Stripe covers nothing, so settle only what it leaves. Settled after a refund another way, the charge is marked refunded outside Stripe and the charge page blocks any further Stripe refund: Stripe doesn't count the failed refund and the late win lifts the 14-day window, so without the mark it offered the whole amount again, for good, until the settled refund came to count as refunded ([above](#late-wins); Codex-3xnta); the mark stays (owner decision 5). So a Stripe refund comes first or not at all, and the settle dialog's "Refunded another way" says so: "Make any Stripe refund first: once this is marked, the charge can't be refunded through Stripe." (Codex-ohlcx). It knows the late win's refund by our record only (`late_win_refund_id`, on a charge not yet marked): one known only from Stripe's metadata gets no warning, and its settle still marks the charge. "Re-pay payees" (creators re-paid) is refused for it, 422 `LATE_WIN_REFUND_NOT_REPAYABLE` (owner decision 2026-11-08, "Block it in code"): the buyer is still owed this money, so its clawback stands |
| Late win: Stripe canceled the refund of the payment, so the buyer was not refunded. Support must settle it by hand | Settled as for a failed refund, but the Failed refunds queue lists only `failed` ones, so this alert is how support finds it (owner decision 2026-11-05). It took nothing from the creators | Settle it with the owner; the buyer has not been refunded. If the owner refunds the buyer another way, record it with the UPDATE in [R19 (b)](release-checklist.md#r19--before-any-workers-rollback-late-wins-still-being-undone): a canceled refund never reaches Failed refunds, so nothing else marks the charge refunded outside Stripe, and the charge page would offer a Stripe refund again for good |
| Late win on a charge marked paid another way: no refund was made, so settle the buyer by hand | The chargeback of a blocked payment was lost short, support paid the rest another way and marked the charge, and the bank has now reversed the loss (owner D62). The late win's refund of what is left of the charge would pay the buyer twice, so none was made; the rest of the undo ran, and its outcome is marked, so this fires once: the early signal of "owed again" (D63), which the hourly report then repeats. It names `chargeId`, `disputeId`, `purchaseId`, `chargeAmountCents` (the payment), `stripeRefundedCents` (what Stripe shows refunded on the charge now), `paidAnotherWayAt`, `paidAnotherWayCents` (what the first mark paid) and `owedCents` (what is owed again, by the one sum above; both null when the mark is another writer's, such as a late win settled by hand) | Open the charge: it shows "£X is owed to the buyer again". Pay `owedCents` another way, then mark it paid another way a second time ([above](#a-blocked-payments-chargeback-lost-short-paid-another-way)). The charge stays blocked from Stripe refunds |
| A won dispute was reported lost: nothing changed, check it in Stripe | Stripe now says lost a dispute we hold as won. Nothing was changed | Check the dispute in Stripe's Dashboard |
| The hourly late-win check read its page limit of Stripe's disputes | More than 300 disputes since our oldest lost one: the older ones weren't re-checked this run | None by itself; if it repeats, the check needs a wider limit |
| The hourly late-win check could not read a page of Stripe's disputes / could not re-check lost disputes for a late win | A Stripe or database read failed; the next run retries | None unless it repeats |
| WEB_APP_URL is unset or not a URL: the late win's access-restored email has no working link, so it was not sent | `WEB_APP_URL` on ecom-api is unset, or isn't an http(s) URL with a host, so the email would have no working link. Not sent, and not retried (`disputeId`); their access is back | Set `WEB_APP_URL` on ecom-api to the web app's address. Tell the buyer another way, if you want them told |
| Late win: the buyer's access-restored email could not be claimed, so it was not sent, and it is not retried | The send-once claim's database write failed, after the outcome was marked, so nothing comes back to it (`disputeId`, `userId`, `error`, and `cause`: the innermost error's name, message and code). Their access is back | None for the money. Tell the buyer another way, if you want them told |
| Late win: the buyer's access-restored email was not sent: the charge has no email address (warning) | The charge has no billing or receipt address. Not retried; their access is back (`disputeId`, `userId`, never an address) | As above |
| Late win: the buyer's access-restored email was not sent: the item's title could not be read (warning) | The item's title couldn't be read for the email. Not retried; their access is back (`disputeId`, `userId`) | As above |
| Dispute lost run found it no longer lost (a late win overtook it): its outcome is left for the late win to mark (warning, no `errorId`) | A retry of an unfinished loss ran while the dispute was won late. It marked nothing, so the late win's undo still restores, re-pays and refunds | None |

A late-win step that fails otherwise raises the reconcile's existing "A dispute
could not be settled by the hourly reconcile; the next run retries it"
(`disputeId`, `status`, `error`, and `cause`: the innermost error's name,
message and code, which for a Stripe failure is Stripe's own message), and is
retried every hour. A refund Stripe didn't make is the exception: its own
alert above has already fired, so the reconcile logs one warning instead of a
second error, "A late win's settle stopped at its refund, which the refund
step has already alerted; the next run retries it" (`disputeId`, `purchaseId`,
`chargeId`, no `errorId`). So each try raises one error, by the webhook or the
hourly run alike.

Two hourly warnings are expected while a win settles, each with no `errorId`,
and need nothing done. The hourly retry of a failed clawback whose charge has
a won chargeback still settling logs "Retrying a failed clawback waits for a
won chargeback on its charge to settle; the next run tries again" (`chargeId`,
`disputeId`), in place of its "Retrying a failed clawback failed; the next run
tries again" error. The reconcile, settling a dispute while a won chargeback
on the same charge is still settling, logs "A dispute's settle waits for a won
chargeback on its charge to settle; the next run retries it" (`disputeId`,
`chargeId`, `settlingDisputeId`), in place of its error above.
`settlingDisputeId` can equal `disputeId`: in S1's race the win it waits for
can be its own. Either one that keeps coming back means the win it waits for
isn't settling: look at that dispute's own alerts.

A late win settled by hand before the release is recorded as applied by
[release step R18](release-checklist.md#r18--lost-chargebacks-already-settled-by-hand),
so nothing runs again for it.

### Settling a late-win refund Stripe won't make

A late-win refund that Stripe keeps refusing is retried every hour, with no
end (owner decision 2026-10-23). The row stays won and unapplied: the alert
repeats, the creators' pay-back stays held, and every support refund of the
charge is refused with `CHARGEBACK_SETTLING`. Once Stripe will clearly never
make it, a person settles it (owner decision 2026-11-08, "Runbook step, you OK
each"): the hourly retry is stopped, the payment is taken back from the
creators as the refund would have taken it, their pay-back is released, and the
buyer is refunded another way.

**Never refund the buyer another way while the retry is running.** If the
cause clears, the next hourly run refunds them through Stripe as well, and they
are paid twice. Refund another way only once step 3 below has shown the retry
has stopped. Failed refunds holds to this: while the late win is being undone,
a settle of any refund on its charge is refused (422
`REFUND_AWAITS_PAYMENT_REFUND`, `late_win`; review r8).

Do it only with the owner's OK, for each case. Run the SQL in the Neon console's
SQL Editor, with the dispute's id (`du_…`, from the alert) in place of `du_…`.

1. **Read the case** (read-only). In the first result, the row must be `won`,
   with `late_won_at` set and `outcome_applied_at` and `late_win_refund_id`
   empty. The purchase must be `refunded`, `amount_cents` must equal
   `amount_paid_cents`, and `refunds_recorded` must be 0. In Stripe's
   Dashboard, the charge must have no refund. The second result lists the
   sale's slices, and every `verdict` must be `held` or `platform`. A duplicate
   payment lists no slices. Any `STOP`, or anything else above, and the case
   isn't this step's: take it to the owner.
2. **Settle it** (writes; the owner's OK first). Run it between :20 and :50 past
   the hour, so the hourly run isn't partway through the row. Run it only once
   Stripe has no delivery of the dispute's event still to retry (the event's
   webhook attempts in the Dashboard). It runs as one block:
   - it checks step 1 again, under a lock on the dispute;
   - it cancels each held re-pay row (`cancelled_by_refund`, never sent): the
     creators give back the first payment, as the refund would have taken it;
   - it marks the outcome applied: the retry stops, and the hold on the pay-back
     is released, with nothing left in it to pay;
   - it records `refunded_outside_stripe_at`: from then on, the only way to
     refund this charge is outside Stripe. Support's refund route refuses it
     (`REFUNDED_OUTSIDE_STRIPE`), and the charge page says so.

   Anything not as expected raises an error and writes nothing. It ends with
   "Settled du_…: N re-pay row(s) cancelled, outcome applied".
3. **Check that the retry has stopped** (read-only), once the next hourly run
   (:00) has passed. `outcome_applied_at` and `refunded_outside_stripe_at`
   must be set, `late_win_refund_id` still empty, and every re-pay row
   `cancelled_by_refund` with no transfer. In Stripe, the charge must still have
   no refund, and no late-win refund alert (either wording above) can have
   named the dispute since step 2. If `late_win_refund_id` is set, or Stripe shows a
   refund, a run already in flight refunded the buyer after all. **Don't refund
   them another way**, and take it to the owner. That refund's clawback finds
   the re-pay rows cancelled and records `slice_repaid` debts for a person.
   They aren't owed, because step 2 already took those shares.
4. **Refund the buyer another way**, for the charge's amount. Write down, with
   the case:
   - the dispute id;
   - the last alert's `errorId`;
   - step 2's line;
   - how and when the buyer was refunded.

Step 2's changes differ from a real refund in bookkeeping only. There's no
`refunds` row, so the charge page lists no refund. The re-pay rows carry no
refund step, since there is no refund id to name. The purchase keeps the
refund fields the undo restated: `refunded`, with no refund amount, as it showed
while it was stuck.

Step 1:

```sql
BEGIN TRANSACTION READ ONLY;
SELECT d.stripe_dispute_id, d.stripe_charge_id, d.purchase_id, d.status,
       d.amount_cents, pu.amount_paid_cents, pu.status AS purchase_status,
       pu.duplicate_of_purchase_id, d.late_won_at, d.outcome_applied_at,
       d.late_win_refund_id,
       (SELECT count(*) FROM refunds rf
         WHERE rf.stripe_charge_id = d.stripe_charge_id) AS refunds_recorded
  FROM disputes d
  JOIN purchases pu ON pu.id = d.purchase_id
 WHERE d.stripe_dispute_id = 'du_…';
SELECT s.id AS slice, s.payout_type, s.status AS slice_status,
       s.amount_cents AS slice_cents, r.kind, r.status AS step_status,
       r.amount_cents AS step_cents, p.id AS repay, p.status AS repay_status,
       p.amount_cents AS repay_cents,
       CASE
         WHEN s.payout_type = 'platform_fee' THEN 'platform'
         WHEN r.status = 'done' AND r.amount_cents = s.amount_cents
          AND p.status = 'pending' AND p.amount_cents = r.amount_cents
          AND p.stripe_transfer_id IS NULL AND p.last_retry_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM payout_reversals o
                           WHERE o.payout_id = p.id)
           THEN 'held'
         ELSE 'STOP'
       END AS verdict
  FROM disputes d
  JOIN payouts s ON s.purchase_id = d.purchase_id
  LEFT JOIN payout_reversals r
         ON r.payout_id = s.id AND r.cause_type = 'dispute'
        AND r.cause_id = d.stripe_dispute_id
  LEFT JOIN payouts p ON p.id = r.repaid_by_payout_id
 WHERE d.stripe_dispute_id = 'du_…'
   AND NOT EXISTS (SELECT 1 FROM payout_reversals x
                    WHERE x.repaid_by_payout_id = s.id)
   AND NOT EXISTS (SELECT 1 FROM payee_credits c
                    WHERE c.repay_payout_id = s.id)
 ORDER BY s.payout_type, s.id;
ROLLBACK;
```

Step 2:

```sql
DO $$
DECLARE
  dispute_id constant text := 'du_…';
  held int;
  stops int;
  cancelled int;
  marked int;
BEGIN
  -- Still the stuck late-win refund, in the simple shape, and locked.
  PERFORM 1
     FROM disputes d
     JOIN purchases pu ON pu.id = d.purchase_id
    WHERE d.stripe_dispute_id = dispute_id
      AND d.status = 'won' AND d.late_won_at IS NOT NULL
      AND d.outcome_applied_at IS NULL AND d.late_win_refund_id IS NULL
      AND pu.status = 'refunded' AND d.amount_cents = pu.amount_paid_cents
      AND NOT EXISTS (SELECT 1 FROM refunds rf
                       WHERE rf.stripe_charge_id = d.stripe_charge_id)
      FOR UPDATE OF d;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not a stuck late-win refund of the simple shape: nothing written';
  END IF;

  -- Step 1's verdicts again, under the lock.
  SELECT count(*) FILTER (WHERE v.verdict = 'held'),
         count(*) FILTER (WHERE v.verdict = 'STOP')
    INTO held, stops
    FROM (
      SELECT CASE
               WHEN s.payout_type = 'platform_fee' THEN 'platform'
               WHEN r.status = 'done' AND r.amount_cents = s.amount_cents
                AND p.status = 'pending' AND p.amount_cents = r.amount_cents
                AND p.stripe_transfer_id IS NULL AND p.last_retry_at IS NULL
                AND NOT EXISTS (SELECT 1 FROM payout_reversals o
                                 WHERE o.payout_id = p.id)
                 THEN 'held'
               ELSE 'STOP'
             END AS verdict
        FROM disputes d
        JOIN payouts s ON s.purchase_id = d.purchase_id
        LEFT JOIN payout_reversals r
               ON r.payout_id = s.id AND r.cause_type = 'dispute'
              AND r.cause_id = d.stripe_dispute_id
        LEFT JOIN payouts p ON p.id = r.repaid_by_payout_id
       WHERE d.stripe_dispute_id = dispute_id
         AND NOT EXISTS (SELECT 1 FROM payout_reversals x
                          WHERE x.repaid_by_payout_id = s.id)
         AND NOT EXISTS (SELECT 1 FROM payee_credits c
                          WHERE c.repay_payout_id = s.id)
    ) v;
  IF stops > 0 THEN
    RAISE EXCEPTION '% slice(s) are not the simple shape: nothing written', stops;
  END IF;

  -- Take the first payment back from the creators, as the refund's clawback
  -- takes a re-pay row in full: cancelled before it is ever sent.
  UPDATE payouts p
     SET status = 'cancelled_by_refund',
         resolved_at = COALESCE(p.resolved_at, now()),
         updated_at = now()
    FROM payout_reversals r
   WHERE r.repaid_by_payout_id = p.id
     AND r.cause_type = 'dispute' AND r.cause_id = dispute_id
     AND p.status = 'pending' AND p.stripe_transfer_id IS NULL
     AND p.last_retry_at IS NULL;
  GET DIAGNOSTICS cancelled = ROW_COUNT;
  IF cancelled <> held THEN
    RAISE EXCEPTION 'Cancelled % re-pay rows, expected %: nothing written', cancelled, held;
  END IF;

  -- Stop the retry and release the hold: the outcome is applied. From now
  -- on the charge is refunded outside Stripe only: support's refund route
  -- refuses it (REFUNDED_OUTSIDE_STRIPE).
  UPDATE disputes
     SET outcome_applied_at = GREATEST(now(), late_won_at),
         refunded_outside_stripe_at = now()
   WHERE stripe_dispute_id = dispute_id
     AND status = 'won' AND late_won_at IS NOT NULL
     AND outcome_applied_at IS NULL AND late_win_refund_id IS NULL;
  GET DIAGNOSTICS marked = ROW_COUNT;
  IF marked <> 1 THEN
    RAISE EXCEPTION 'Marked % disputes, expected 1: nothing written', marked;
  END IF;

  RAISE NOTICE 'Settled %: % re-pay row(s) cancelled, outcome applied', dispute_id, cancelled;
END $$;
```

Step 3:

```sql
BEGIN TRANSACTION READ ONLY;
SELECT d.status, d.outcome_applied_at, d.late_won_at, d.late_win_refund_id,
       d.refunded_outside_stripe_at
  FROM disputes d
 WHERE d.stripe_dispute_id = 'du_…';
SELECT p.id AS repay, p.status, p.stripe_transfer_id
  FROM payout_reversals r
  JOIN payouts p ON p.id = r.repaid_by_payout_id
 WHERE r.cause_type = 'dispute' AND r.cause_id = 'du_…';
ROLLBACK;
```

## Payout schedule backfill

`packages/database/scripts/backfill-payout-schedule.ts` moves Connect accounts
made before manual payouts (`Codex-2hxff.29`) to `interval: 'manual'` with
`debit_negative_balances: false`, and flags them for the daily bank payout. In
production it writes to live Stripe, so it runs only with the owner's OK, after
the deploy:

1. Deploy. New accounts are manual from creation; the job only pays flagged
   accounts.
2. The owner turns off the three Express Dashboard features above.
3. In **test mode**, dry run and then apply on one production-shaped account
   (`requirement_collection: 'stripe'`), and check Stripe accepted both settings.
4. Production dry run (writes nothing; set `DATABASE_URL` and the live
   `STRIPE_SECRET_KEY` in the shell; no env file is read for production):

   ```text
   pnpm --filter @codex/database exec tsx scripts/backfill-payout-schedule.ts --env production
   ```

   One line per account (our row id, never an email): its `codex_env` tag,
   schedule, bank debit, GBP balance and the action (`switch`, `already manual +
   debit off`, `skip: env tag differs`, `skip: deauthorized`, `skip: Stripe error
   <code>`), then the counts and a checksum of the accounts to switch.
5. The owner reads it and gives the OK. Then apply, with the dry run's checksum:

   ```text
   … --env production --apply --confirm <checksum> --live
   ```

   It refuses if the set to switch changed since the dry run, updates each under
   `codex_manual_payouts_<acct>`, checks what Stripe returns, and only then flags
   the account. A re-run skips the done ones.
6. The next 08:00 London run pays out the money older than 14 days.

**An account that leaves the daily payout.** If someone changes an account's
payout schedule or bank debit in the Stripe Dashboard, its `account.updated`
takes it off the daily bank payout (Stripe's own schedule pays it from then on)
and raises an error alert, `Connect payout settings were changed in Stripe`, with
the `stripeAccountId`. Before it clears the flag it asks Stripe for the live
account, so a late or replayed event does not drop an account whose settings are
right; if Stripe cannot be asked, the flag stays and a different alert says so.
To heal, either put back manual payouts with bank debit off on that account in
Stripe (its next `account.updated` flags it again), or re-run this backfill:
the dry run lists the account as `switch`, and `--apply` switches it and flags
it. An account already back on both settings is listed as
`already manual + debit off` and is flagged without a Stripe write.

## Local development

- `stripe listen --forward-to http://localhost:42072/webhooks/stripe/dev`, with
  every `STRIPE_WEBHOOK_SECRET_*` set to the secret the CLI prints. The dev route
  dispatches each event to the right handler by type, and routes every event
  production handles: `product.*` and `price.*` go to the subscription handler
  (`Codex-2hxff.24`).
- Hosted dev endpoints are created by `.github/scripts/setup-stripe-dev-webhooks.sh`.
  Its endpoint list mirrors the production table above: the same endpoints,
  events and connected-accounts scope. Change both together. The script creates
  endpoints and does not update existing ones, so an endpoint made by an older
  copy needs its events edited, or the endpoint recreated. No hosted dev
  environment is deployed today (`ecom-api.dev.revelations.studio` does not
  resolve).
- A Cloudflare tunnel (`ecom-api-local.revelations.studio` → `localhost:42072`)
  can receive real endpoint deliveries locally.
- Seeds refuse live keys. Seeded subscriptions take the default subscription
  split, through the same functions a live invoice uses, and no agreements: a
  real org has none until a proposal is accepted (`Codex-2hxff.24`).
- Run the dev stack with `pnpm dev` from the repository root.

## Testing

Continuous integration should exercise the money paths end to end, delivering
signed webhook events (the scheme above) so the handlers run for real.

**What CI proves today** (`e2e/tests/12-purchase-refund-round-trip.test.ts`,
in the E2E API job; owner decision 2026-10-27, "Purchases and refunds"). The
PaymentIntent, its charge and the refunds are real test-mode objects, tagged
`codex_env: test` so production ignores their events. Each event is signed
with the secret of the route production uses. The expected amounts are this
spec's, to the penny:

- **one-off purchase completion → entitlement → payouts**:
  `checkout.session.completed` on `/webhooks/stripe/booking` records the
  purchase and its split and grants the entitlement. It writes one payout row
  per slice, keyed on the charge (`latest_charge`), summing to the price;
- **a full refund**: `charge.refunded` on `/webhooks/stripe/payment` makes the
  purchase `refunded` and ends access. It cancels the unpaid slices and retains
  the platform fee;
- **a partial refund**: access stays, and each slice is reduced by its share,
  rounded down, with the rounding left to the platform.

The creator's Connect account cannot take charges, so the slices are pending:
no transfer is made and none is reversed. A paid slice and its transfer
reversal are still not exercised in CI. Tests 04, 05 and 06 still deliver
invented PaymentIntent ids, so they prove the purchase and its access, and
write no payout rows.

Still **gap** (`Codex-2hxff.25`, later batches):

- a dispute opened and closed;
- subscription created, renewed, cancelled, and its payment failing;
- pending payouts drained when a Connect account becomes payable;
- an agreement changing a split;
- a support grant giving access.

Constraints: one pull request in CI at a time, no sharding of E2E Web, no paid
Neon plan.
