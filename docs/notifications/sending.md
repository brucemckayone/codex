# Which service sends an email, and what follows a refusal

Only notifications-api sends. `EmailDelivery`
(`packages/notifications/src/services/email-delivery.ts`) hands each email to a
mail service. **Resend** is the standing service. **Cloudflare Email Service**
takes over from it: where Cloudflare sends, Resend is the reserve, so that no
limit or outage of a new service keeps anybody from joining or signing in.

| Setting (notifications-api) | Where | What it does |
|---|---|---|
| `EMAIL_SERVICE` | `wrangler.jsonc`, production | `cloudflare`: everybody's email goes there first. Anything else: Resend |
| `EMAIL_TRY_CLOUDFLARE` | a secret, set in the dashboard | Addresses, with commas between, that go through Cloudflare already |
| `EMAIL` | `wrangler.jsonc`, production | The binding. Never `"remote": true`: that sends real email from a laptop |
| `RESEND_API_KEY` | a secret, by the upload script | Needed as long as Resend is the reserve |

- **Never write `EMAIL_TRY_CLOUDFLARE` as a var.** A var with a secret's name
  deletes the secret. A deploy and the upload script leave the secret alone.
- **Don't count on `allowed_sender_addresses`.** After each deploy our secret
  upload sends the other bindings back as type and name only, so that limit may
  fall away. Sending goes on. Look at the live binding when it matters.
- `USE_MOCK_EMAIL` and `MAILHOG_URL` keep both services out.

## After a refusal

Each service puts its own error names into six meanings (`SendFailureKind`).
Cloudflare's codes: `cloudflare-provider.ts`. Resend's: `resend-provider.ts`.

| Meaning | Cloudflare says | Then |
|---|---|---|
| `service`: not taken, it can't send now | daily limit, domain not ready, account paused, plan, our binding's limits, no binding | The reserve, at once |
| `busy`: not taken, too fast | `E_RATE_LIMIT_EXCEEDED` | Again after 1 s and 2 s, then the reserve |
| `message`: not taken, something we sent | `E_VALIDATION_ERROR`, a header or size code, a `TypeError` | The reserve, at once |
| `outage`: it says it is down | `E_INTERNAL_SERVER_ERROR` | Again after 1 s and 2 s, then the reserve |
| `address`: this address can't be reached | `E_RECIPIENT_SUPPRESSED`, `E_DELIVERY_FAILED` | Stop |
| `unclear`: no answer we can read | anything else, or none in 10 s | Stop: it may have gone |

- After an outage the email may have gone, and a double carries the same link.
  That is the smaller harm: otherwise nobody gets in while it lasts.
- Resend gets the log row's id as its idempotency key, so asking it again never
  sends twice. Cloudflare has no such key.
- Both get that id as the header `X-Entity-Ref-ID`. It keeps two emails with the
  same subject apart in Gmail, which otherwise folds the second one away. It must
  be the same at every try: Resend refuses a known key with other content.
- `E_RECIPIENT_SUPPRESSED` is also the answer when OUR address is blocked, which
  stops every email. Many at once means that. A full mailbox blocks an address
  for a day; the dashboard lifts a block by hand.
- The worker needs `enhanced_error_serialization`: without it an error may lose
  its `code` on the way. The words are read too, in case.
- Every refusal is logged ("Email refused") with service, code and try. Use of
  the reserve and an email nobody took are errors. No line has an address in it.

**A price change writes to every member at once.** If the daily limit is reached
halfway, each later email is refused, so not taken, and goes through Resend. No
double, and nobody counts as told whose email no service took.

## The log, and news that comes later

`email_audit_logs` keeps the service and its number for the email (`service`,
`message_id`). `success` means a service took it, not that it arrived. It keeps
the letter's data too, but for a link that confirms an address or sets a new
password (`loggedData`).

Cloudflare tells a queue when an email it took bounced, failed or was dropped as
spam. `handleEmailEvents` reads the queue and `EmailOutcomeService` marks the row
`failed`, with the reason in codes. It finds the row by the number, else by
address and time, and only when exactly one row fits. A reader's spam complaint
is logged and changes nothing: they have the email.

It sends nothing again. A price notice already counted as accepted stays so on
the price change's own row, so the error in the log is what tells us.

## The try, before everybody is switched

With the owner's own addresses at several mail services, in
`EMAIL_TRY_CLOUDFLARE`, and NOT verified in the Cloudflare account: verified ones
skip the plan check and the daily limit.

1. Before the domain is set up: ask for a new password. It must arrive, through
   Resend, and our log must show Cloudflare's code. That proves the reserve.
2. Set the domain up (Compute, Email Service, Email Sending, Onboard Domain). The
   DMARC record stays as it was, and Resend's records too.
3. At each address: confirm an email, a new password from a space and from the
   platform. At one: a receipt, and a name with a comma, quotes and an accent.
4. Look at: inbox or spam, the sender's name, the logo, where the link lands,
   SPF, DKIM and DMARC. In Cloudflare's activity log: Delivered, and whether its
   number is the one in our row.
5. Block one of the addresses by hand and ask again: it stops, and our row says
   why.

## The switch

1. The try passed at every address.
2. "Email preview" is OFF for the domain. It keeps a readable copy of each email
   for about a week, and ours carry sign-in links.
3. The daily limit is read, and well above the largest price change.
4. The queue exists, subscribed to bounced, failed, rejected and complained.
5. `EMAIL_SERVICE` to `cloudflare`, and the queue as `queues.consumers`, in one
   change.

**Back in one step:** `EMAIL_SERVICE` to `resend` in the worker's settings in the
dashboard. The next deploy brings back what `wrangler.jsonc` says, so change it
there the same day.

Cloudflare takes transactional email only. `weekly-digest` and
`new-content-published` are not sent today, and need a decision of their own.
