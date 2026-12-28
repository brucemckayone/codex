# Who an email is from, and how it looks

`Letterheads` (`packages/notifications/src/services/letterhead.ts`) answers both
for one template and one space, from one read of the space kept for five
minutes.

| Email | Name, as sender and in the text | Logo and colours |
|---|---|---|
| A letter to a space's members (`TO_MEMBERS`), with its `organizationId` | the space's | the space's, with "Powered by" us at the foot |
| Any other email of a space: its team, its creators, agreements, payouts | ours | the space's logo and `primaryColor` |
| An email of no space | ours | ours |

A space that cannot be read never holds an email back: it goes as ours.

## The four account emails

Confirm your email, new password, password changed and welcome name a space only
when we vouch for it (`mayNameAccountEmails` in `@codex/validation`). The auth
worker asks, and gives no `organizationId` for any other space. Their links lead
back to the space either way.

They greet somebody by the name they typed, or as "there" when it reads as an
address or is longer than a name may be (`nameToGreet` in the auth worker).

## The letter

- Its words are in `packages/database/scripts/member-letters.ts`, one letter with
  one shape. A mail program reads no stylesheet of ours, and some drop the styles
  in the head, so each colour is written on its element, from the `look…` tokens
  (`letterDress`): by day, and in the dark for the programs that ask.
- A space with the drawn look has its parchment and red. Any other has its main
  colour on the button, and its own background where our words read on it.
- The seed skips a template that exists, so a changed text needs a migration too.
  It changes only the rows that are still ours word for word, as 0144 does.
- A new letter to members needs its name in `TO_MEMBERS`, its words in
  `member-letters.ts`, and `organizationId` on the send.
- The name before an address goes through `mailbox()`: a space's name is whatever
  somebody called it.

## The logo

content-api answers `/api/content/public/email-logo/{space}/{version}.png` with a
small PNG (`ImageProcessingService.emailLogo`), made when a mail program first asks
and kept beside the logo, with which it goes.

- By the space's id alone. The version makes a new logo a new address, since mail
  programs keep a picture by its address. It is not read: the answer is the logo
  the space has now.
- The email knows from the row whether there is one (`emailLogoPath`), so it never
  waits for a picture. An SVG has no small copy: Photon stops the worker on one.
- Without a logo the picture becomes its words (`emptyPicturesToWords`). In a
  letter it has none, and the name beside it stands alone.
