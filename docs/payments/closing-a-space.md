# Closing a space

A space's owner closes it in Studio. Its plans end, their unused days are paid
back, each member is told, and only then is the space gone. Decided by the owner
on 2026-12-28.

**The space itself**: `organizations.closing_at` (it is closing),
`closing_by_user_id` (who closed it), and `deleted_at` (it is closed). **Its
list**: `space_closing_plans`, one row per plan
(`packages/database/src/schema/space-closings.ts` explains every column).

| Part | Where |
|---|---|
| The service | `SpaceClosingService` in `@codex/subscription` |
| One plan, step by step | `space-closing-plan.ts` |
| Who is on the list, and the forecast | `space-closing-list.ts` |
| What members read | `space-closing-words.ts` |
| Routes: `GET` and `POST /studio/space/closing`, `POST …/held` | ecom-api, `routes/space-closing.ts` |
| The hourly part | ecom-api, `handlers/space-closing-sweep.ts` |

## In order

1. **The owner types the space's name.** An admin is refused. In one
   transaction the space is marked as closing and its list is written. From
   then on [nothing is joined or bought there](#what-is-refused).
2. **Open payment pages are shut**, as far as Stripe lets us.
3. **Each plan on the list** is ended at Stripe, a bill that was due is voided,
   its unused days are paid back, and its member gets one letter.
4. **The space is closed** when no plan is left: its agreements end (each
   creator gets the usual letter), and so do open proposals, invitations and an
   offer of ownership. Its cached pages and its address are cleared.

The answer to the owner comes after step 1. The rest runs for a few seconds
after it, and then hourly inside the payouts sweep, up to 50 plans a run (not on
the 08:00 London run). There is no way back: opening it again is by hand, and its
plans stay ended.

**On the list:** a membership or a portal's own plan that is running, due, set to
end, paused or in dispute. Not one that was never paid for, one that has ended,
or a duplicate, which has its own rule.

## What is paid back

By the day, for each payment on its own, counted from the time Stripe ended the
plan (`unused-days.ts`). A day that has begun counts as unused, and part of a
penny as a whole one.

| The plan | Paid back | `money` |
|---|---|---|
| Running | Its unused days | `paid_back` |
| Set to end by its member, before the space began to close | Nothing | `own_choice` |
| Set to end by the space, for its creator left | Its unused days | `paid_back` |
| Set to end by its member after that | Its unused days: it changed nothing | `paid_back` |
| A payment was due | Nothing; the bill is dropped | `due_dropped` |
| Paused | Nothing | `nothing` |
| A payment in dispute | The bank decides; Stripe refuses a refund | `bank_decides` |
| Paid from customer credit | The card's part only; support is told of the rest | `credit` |

Who set a portal's plan to end is read from Stripe before it is ended: the
off-sale job writes a comment, and for older ones the dates are compared
(`isSetToEndByMember`). Where neither can say, the plan is paid back.

- **Never more than a bill took.** Moving from monthly to yearly made the yearly
  bill smaller by what was left of the month. Closed soon after that, a member
  gets a little less than the unused days are worth: £98.39 and not £98.63, for
  £10 a month, £100 a year after 11 days, and closed 5 days later. The older bill
  isn't asked for the rest: each refund stands on its own, which is what lets a
  closing start again safely.
- **Known gap:** a creator who came back clears their portals' `off_sale_at`. A
  plan set to end before the comment existed then counts as its member's choice.

Each refund goes through `issueRefund` and reverses the creator's and the space's
part, as any refund does. It carries `codex_space_closing` with its row's id.

## When it stops halfway

Each step is written down before the next (`state`: `listed`, `ended`,
`paid_back`, `told`), so it goes on from there:

- a plan that was ended keeps Stripe's end time, so the amount stays the same;
- before a refund is made, the payment's refunds are read: one with this row's id
  is ours, however long ago;
- the letter is claimed before it is sent, so at most one goes.

A plan that fails is tried again an hour later. After three tries it is **held**,
and the alert below asks support to look. The other plans go on, and the space
stays "closing" until all are done.

| Alert | What to do |
|---|---|
| Closing a space: a plan failed 3 times and is held; support must see to it and let it go | Look at the subscription at Stripe by `stripeSubscriptionId`; `code` is Stripe's own reason. Once the cause is gone, a platform owner lets it go: `POST /studio/space/closing/held?organizationId=` |
| Closing a space: customer credit paid some or all of a plan's unused days, and support must pay that part back outside Stripe | Pay `creditNotReturnedCents` back by hand |
| A space with no plans left could not be closed | Nothing: the next hour tries again. Tell engineering if it repeats |

## What is refused

While a space is closing, and once it has closed (`SPACE_CLOSING`, 409,
`refuseShutSpace`): joining a membership or a portal's plan, buying once,
changing a plan or its billing, taking one up again, resuming, and publishing.
Its films stop counting as in use, and it gets no price notices.

**Cancelling is never refused.** It changes nothing about what is paid back.

**A plan that comes too late**, from a payment page that was open at the moment
the space began to close, isn't on the list. It is ended at once and paid back in
full (`closedBeforePlan`, `paidForNobody`).

**Deleting a space** (`DELETE /api/organizations/:id`) is for its owner alone, and
refused while somebody has a plan in it (`SPACE_HAS_PLANS`, 409). Closing it is
the way.

## What members read

- **While it is closing**, their own reads of a plan carry `closingNote`: one
  sentence that says it ends by itself, and what becomes of their money.
- **The letter `space-closing`**, once the plan has ended. The code writes its
  sentence about the money, and it is never empty.
- **Two letters stay silent**: `subscription-cancelled`, which would offer to
  subscribe again, and `refund-processed` for a refund of ours.
