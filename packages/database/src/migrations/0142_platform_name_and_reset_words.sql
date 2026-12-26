-- Two things people read that were ours and not theirs.
--
-- 1. The name in a space's contact settings started out as 'Codex Platform',
--    which is what we call the code. New rows get the platform's own name.
--
--    WHICH ROWS CHANGE: those that hold exactly the old default. Nobody had
--    to choose it to have it: the first save of any contact field wrote it
--    where no name was given, and the form then showed it as the name. Any
--    other name was somebody's, and stays, whatever it begins with.
--
-- 2. The email with the link for a new password said "This link expires in 1
--    hours.", and never that the link works once. The seed is corrected, but
--    it skips a template that exists already, so no deploy reaches the row
--    production has (as for 0098, 0102, 0106, 0117).
--
--    WHICH ROWS CHANGE: a live copy that is still ours word for word: its
--    subject and both its bodies. The seed never had another version of this
--    email, so the two sums below are all there are. One word of somebody
--    else's anywhere, and the whole of it stays theirs, this sentence too.
--
-- A release runs this before the workers are new. The email keeps the tokens
-- it had, and the auth worker of either release sends "1" for the hours. The
-- name is only shown in the Studio's settings. A space whose first save falls
-- in those minutes, through the old worker, still gets the old name there.
--
-- Only rows that change are written, so a second run changes nothing.
ALTER TABLE "contact_settings" ALTER COLUMN "platform_name" SET DEFAULT 'Revelations';--> statement-breakpoint
UPDATE "contact_settings"
SET "platform_name" = 'Revelations', "updated_at" = now()
WHERE "platform_name" = 'Codex Platform';--> statement-breakpoint
UPDATE "email_templates"
SET
  "html_body" = replace(
    "html_body",
    'This link expires in {{expiryHours}} hours.',
    'You can use this link once, and it stops working after {{expiryHours}} hour.'
  ),
  "text_body" = replace(
    "text_body",
    'This link expires in {{expiryHours}} hours.',
    'You can use this link once, and it stops working after {{expiryHours}} hour.'
  ),
  "updated_at" = now()
WHERE "name" = 'password-reset'
  AND "deleted_at" IS NULL
  AND "subject" = 'Reset your password'
  AND md5("html_body") = '10ee6c56b5a3fd4926105124341a3c96'
  AND md5("text_body") = 'b33cd06ce451c2bce8085417b9fb0dc2';
