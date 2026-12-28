-- The letters to a space's members get a new look, and wear the space's name,
-- logo and colours. The words are the ones they had.
--
-- The seed has the new letters (`member-letters.ts`), but it skips a template
-- that exists already, so no deploy reaches the rows production has (as for
-- 0098, 0102, 0106, 0117, 0142).
--
-- WHICH ROWS CHANGE: a live copy of ours that is still ours word for word: its
-- subject and both its bodies. The sums below are of every version the seed
-- ever had of each letter; what an earlier migration made of one is among
-- them. One word of somebody else's anywhere, and the whole of it stays
-- theirs. A space's own template is never touched.
--
-- A release runs this before the workers are new. The notifications worker as
-- it was leaves out the colours it does not know, so for those minutes a letter
-- is black on white, with its button as a plain link, and says our name.
--
-- Only rows that change are written, so a second run changes nothing.
UPDATE "email_templates"
SET
  "subject" = $text$Verify your email address$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">Verify your email</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px">Welcome to {{platformName}}! Please verify your email address by clicking the button below:</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 28px"><tr><td class="l-btn" bgcolor="{{lookButton}}" style="background:{{lookButton}};border-radius:6px"><a href="{{verificationUrl}}" class="l-btn" style="display:inline-block;padding:14px 26px;font-size:17px;line-height:1.2;font-weight:600;color:{{lookButtonInk}};text-decoration:none;border-radius:6px">Verify Email</a></td></tr></table>
<p style="margin:0 0 14px">This link expires in {{expiryHours}} hours.</p>
<p style="margin:0 0 14px">If you didn't create an account, you can safely ignore this email.</p>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

Welcome to {{platformName}}! Please verify your email address by visiting the link below:

{{verificationUrl}}

This link expires in {{expiryHours}} hours.

If you didn't create an account, you can safely ignore this email.

{{platformName}}
{{contactUrl}}$text$,
  "updated_at" = now()
WHERE "name" = 'email-verification'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    '4b9900f43c546484ef5e1d785feb78ef'
  );--> statement-breakpoint
UPDATE "email_templates"
SET
  "subject" = $text$Reset your password$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">Reset your password</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px">We received a request to reset your password for your {{platformName}} account. Click the button below to choose a new password:</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 28px"><tr><td class="l-btn" bgcolor="{{lookButton}}" style="background:{{lookButton}};border-radius:6px"><a href="{{resetUrl}}" class="l-btn" style="display:inline-block;padding:14px 26px;font-size:17px;line-height:1.2;font-weight:600;color:{{lookButtonInk}};text-decoration:none;border-radius:6px">Reset Password</a></td></tr></table>
<p style="margin:0 0 14px">You can use this link once, and it stops working after {{expiryHours}} hour.</p>
<p style="margin:0 0 14px">If you didn't request this change, you can safely ignore this email. Your password will remain unchanged.</p>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

We received a request to reset your password for your {{platformName}} account. Visit the link below to choose a new password:

{{resetUrl}}

You can use this link once, and it stops working after {{expiryHours}} hour.

If you didn't request this change, you can safely ignore this email. Your password will remain unchanged.

{{platformName}}
{{contactUrl}}$text$,
  "updated_at" = now()
WHERE "name" = 'password-reset'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    '299336a3b447619be272a86954765832',
    'de500f01b1e21a4a2dfbde6e66cf563f'
  );--> statement-breakpoint
UPDATE "email_templates"
SET
  "subject" = $text$Your password has been changed$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">Password Changed</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px">This is a confirmation that the password for your {{platformName}} account has been successfully changed.</p>
<p style="margin:0 0 14px">If you didn't make this change, please contact our support team immediately:</p>
<p style="margin:0 0 14px"><a href="mailto:{{supportEmail}}" class="l-ink" style="color:{{lookInk}}">{{supportEmail}}</a></p>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

This is a confirmation that the password for your {{platformName}} account has been successfully changed.

If you didn't make this change, please contact our support team immediately:
{{supportEmail}}

{{platformName}}$text$,
  "updated_at" = now()
WHERE "name" = 'password-changed'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    'a401cee3272ecfe2805c1c0f8bae6fc7'
  );--> statement-breakpoint
UPDATE "email_templates"
SET
  "subject" = $text$Receipt for your purchase from {{platformName}}$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">Thank you for your purchase!</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px">Your purchase was successful. Here are your order details:</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 8px"><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Item</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{contentTitle}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Amount</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{priceFormatted}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Date</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{purchaseDate}}</td></tr></table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 28px"><tr><td class="l-btn" bgcolor="{{lookButton}}" style="background:{{lookButton}};border-radius:6px"><a href="{{contentUrl}}" class="l-btn" style="display:inline-block;padding:14px 26px;font-size:17px;line-height:1.2;font-weight:600;color:{{lookButtonInk}};text-decoration:none;border-radius:6px">Access Content</a></td></tr></table>
<p style="margin:0 0 14px">If you have any questions, please contact our support team at {{supportEmail}}.</p>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

Thank you for your purchase from {{platformName}}!

Your purchase was successful. Here are your order details:

Item: {{contentTitle}}
Amount: {{priceFormatted}}
Date: {{purchaseDate}}

Access your content here:
{{contentUrl}}

If you have any questions, please contact our support team at {{supportEmail}}.

{{platformName}}
{{contactUrl}}$text$,
  "updated_at" = now()
WHERE "name" = 'purchase-receipt'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    'c5109198876cda0aa5b04cd81f40417c',
    '1a94b095642202bdbab0ce6728726927'
  );--> statement-breakpoint
UPDATE "email_templates"
SET
  "subject" = $text$Subscription confirmed - {{planName}}$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">Subscription Confirmed</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px">Your subscription has been set up successfully.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 8px"><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Plan</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{planName}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Amount</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{priceFormatted}} / {{billingInterval}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Next billing date</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{nextBillingDate}}</td></tr></table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 28px"><tr><td class="l-btn" bgcolor="{{lookButton}}" style="background:{{lookButton}};border-radius:6px"><a href="{{manageUrl}}" class="l-btn" style="display:inline-block;padding:14px 26px;font-size:17px;line-height:1.2;font-weight:600;color:{{lookButtonInk}};text-decoration:none;border-radius:6px">Manage Subscription</a></td></tr></table>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

Your subscription has been set up successfully.

Plan: {{planName}}
Amount: {{priceFormatted}} / {{billingInterval}}
Next billing date: {{nextBillingDate}}

Manage your subscription: {{manageUrl}}

{{platformName}}$text$,
  "updated_at" = now()
WHERE "name" = 'subscription-created'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    '1d77d3012c2b514707d0ec94e087a6eb'
  );--> statement-breakpoint
UPDATE "email_templates"
SET
  "subject" = $text$Subscription renewed - {{planName}}$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">Subscription Renewed</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px">Your subscription has been renewed.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 8px"><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Plan</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{planName}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Amount charged</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{priceFormatted}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Billing date</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{billingDate}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Next billing date</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{nextBillingDate}}</td></tr></table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 28px"><tr><td class="l-btn" bgcolor="{{lookButton}}" style="background:{{lookButton}};border-radius:6px"><a href="{{manageUrl}}" class="l-btn" style="display:inline-block;padding:14px 26px;font-size:17px;line-height:1.2;font-weight:600;color:{{lookButtonInk}};text-decoration:none;border-radius:6px">Manage Subscription</a></td></tr></table>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

Your subscription has been renewed.

Plan: {{planName}}
Amount charged: {{priceFormatted}}
Billing date: {{billingDate}}
Next billing date: {{nextBillingDate}}

Manage your subscription: {{manageUrl}}

{{platformName}}$text$,
  "updated_at" = now()
WHERE "name" = 'subscription-renewed'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    '79c5113077e7ee44697a586deaeb7b5b'
  );--> statement-breakpoint
UPDATE "email_templates"
SET
  "subject" = $text$Payment failed - action required$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">Payment Failed</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px">We were unable to process your payment of <strong>{{priceFormatted}}</strong> for <strong>{{planName}}</strong>.</p>
<p style="margin:0 0 14px">We'll retry on <strong>{{retryDate}}</strong>. Please update your payment method to avoid interruption.</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 28px"><tr><td class="l-btn" bgcolor="{{lookButton}}" style="background:{{lookButton}};border-radius:6px"><a href="{{updatePaymentUrl}}" class="l-btn" style="display:inline-block;padding:14px 26px;font-size:17px;line-height:1.2;font-weight:600;color:{{lookButtonInk}};text-decoration:none;border-radius:6px">Update Payment Method</a></td></tr></table>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

We were unable to process your payment of {{priceFormatted}} for {{planName}}.

We'll retry on {{retryDate}}. Please update your payment method:
{{updatePaymentUrl}}

{{platformName}}$text$,
  "updated_at" = now()
WHERE "name" = 'payment-failed'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    '4a5b6bce3126517c607a569e59eec578'
  );--> statement-breakpoint
UPDATE "email_templates"
SET
  "subject" = $text$Subscription cancelled - {{planName}}$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">Subscription Cancelled</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px">Your subscription to <strong>{{planName}}</strong> has been cancelled.</p>
<p style="margin:0 0 14px">You'll still have access until <strong>{{accessEndDate}}</strong>.</p>
<p style="margin:0 0 14px">Changed your mind?</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 28px"><tr><td class="l-btn" bgcolor="{{lookButton}}" style="background:{{lookButton}};border-radius:6px"><a href="{{resubscribeUrl}}" class="l-btn" style="display:inline-block;padding:14px 26px;font-size:17px;line-height:1.2;font-weight:600;color:{{lookButtonInk}};text-decoration:none;border-radius:6px">Resubscribe</a></td></tr></table>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

Your subscription to {{planName}} has been cancelled.

You'll still have access until {{accessEndDate}}.

Changed your mind? Resubscribe here: {{resubscribeUrl}}

{{platformName}}$text$,
  "updated_at" = now()
WHERE "name" = 'subscription-cancelled'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    '6cc5563b8b6af06b109094a3483b8a61'
  );--> statement-breakpoint
UPDATE "email_templates"
SET
  "subject" = $text$Your {{planName}} subscription price is changing$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">Subscription Price Update</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px">We're writing to let you know that the price of your <strong>{{planName}}</strong> subscription is changing from <strong>{{effectiveDate}}</strong>.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 8px"><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Current price</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{oldPriceFormatted}} / {{billingInterval}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">New price</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{newPriceFormatted}} / {{billingInterval}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Effective from</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{effectiveDate}}</td></tr></table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 28px"><tr><td class="l-btn" bgcolor="{{lookButton}}" style="background:{{lookButton}};border-radius:6px"><a href="{{manageUrl}}" class="l-btn" style="display:inline-block;padding:14px 26px;font-size:17px;line-height:1.2;font-weight:600;color:{{lookButtonInk}};text-decoration:none;border-radius:6px">Manage Subscription</a></td></tr></table>
<p style="margin:0 0 14px">No action is needed if you're happy to continue — your subscription renews at the new price from {{effectiveDate}}. Renewals before then stay at your current price.</p>
<p style="margin:0 0 14px">If you'd prefer not to continue at the new price, you can cancel any time before <strong>{{effectiveDate}}</strong> from your subscription management page.</p>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

We're writing to let you know that the price of your {{planName}} subscription is changing from {{effectiveDate}}.

Current price: {{oldPriceFormatted}} / {{billingInterval}}
New price: {{newPriceFormatted}} / {{billingInterval}}
Effective from: {{effectiveDate}}

No action is needed if you're happy to continue — your subscription renews at the new price from {{effectiveDate}}. Renewals before then stay at your current price.

If you'd prefer not to continue at the new price, you can cancel any time before {{effectiveDate}} from your subscription management page:
{{manageUrl}}

{{platformName}}$text$,
  "updated_at" = now()
WHERE "name" = 'subscription-tier-price-change'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    'af5cf912e0925db5e14b21a314a1b319',
    'd95104eca519cceaca22e893133a7749'
  );--> statement-breakpoint
UPDATE "email_templates"
SET
  "subject" = $text$Refund processed - {{platformName}}$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">Refund Processed</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px">Your refund has been processed. {{accessNote}}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 8px"><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Item</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{contentTitle}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Refund amount</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{refundAmount}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Original amount</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{originalAmount}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Refund date</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{refundDate}}</td></tr></table>
<p style="margin:0 0 14px">The refund should appear on your statement within 5-10 business days.</p>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

Your refund has been processed. {{accessNote}}

Item: {{contentTitle}}
Refund amount: {{refundAmount}}
Original amount: {{originalAmount}}
Refund date: {{refundDate}}

The refund should appear on your statement within 5-10 business days.

{{platformName}}$text$,
  "updated_at" = now()
WHERE "name" = 'refund-processed'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    '0650c397e86aa0d61ce8a2c59179b6c7',
    'fc0f432af46c15e12e68c3250d019977'
  );--> statement-breakpoint
UPDATE "email_templates"
SET
  "subject" = $text$Your access is back - {{platformName}}$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">Your access is back</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px">Your bank has confirmed your payment for <strong>{{contentTitle}}</strong>, {{accessSentence}}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 8px"><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Item</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{contentTitle}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Amount</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{amount}}</td></tr><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">Paid</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{paidOn}}</td></tr></table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 28px"><tr><td class="l-btn" bgcolor="{{lookButton}}" style="background:{{lookButton}};border-radius:6px"><a href="{{itemUrl}}" class="l-btn" style="display:inline-block;padding:14px 26px;font-size:17px;line-height:1.2;font-weight:600;color:{{lookButtonInk}};text-decoration:none;border-radius:6px">{{buttonLabel}}</a></td></tr></table>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

Your bank has confirmed your payment for {{contentTitle}}, {{accessSentence}}

Item: {{contentTitle}}
Amount: {{amount}}
Paid: {{paidOn}}

{{buttonLabel}}: {{itemUrl}}

{{platformName}}$text$,
  "updated_at" = now()
WHERE "name" = 'purchase-access-restored'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    '2e62594e14871f397f1c48538725d719',
    '4b479491edfb7d2e069278cd39f21530'
  );--> statement-breakpoint
UPDATE "email_templates"
SET
  "subject" = $text$Welcome to {{platformName}}$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">Welcome!</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px">Welcome to {{platformName}}! Your email has been verified and your account is ready.</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 28px"><tr><td class="l-btn" bgcolor="{{lookButton}}" style="background:{{lookButton}};border-radius:6px"><a href="{{exploreUrl}}" class="l-btn" style="display:inline-block;padding:14px 26px;font-size:17px;line-height:1.2;font-weight:600;color:{{lookButtonInk}};text-decoration:none;border-radius:6px">Start Exploring</a></td></tr></table>
<p style="margin:0 0 14px">You can also <a href="{{loginUrl}}" class="l-ink" style="color:{{lookInk}}">sign in here</a> at any time.</p>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

Welcome to {{platformName}}! Your email has been verified and your account is ready.

Start exploring: {{exploreUrl}}
Sign in: {{loginUrl}}

{{platformName}}$text$,
  "updated_at" = now()
WHERE "name" = 'welcome'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    '29ed0a0aaf7a3dc8d184721ef6a94339'
  );--> statement-breakpoint
UPDATE "email_templates"
SET
  "subject" = $text${{courseTitle}} is no longer offered$text$,
  "html_body" = $letter$<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.l-paper{background:{{lookPaperDark}}!important}.l-ink{color:{{lookInkDark}}!important}.l-soft,.l-soft a{color:{{lookSoftDark}}!important}.l-head{color:{{lookHeadingDark}}!important}.l-line{border-color:{{lookLineDark}}!important}.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}}</style></head><body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}"><table role="presentation" width="100%" bgcolor="{{lookPaper}}" class="l-paper" cellpadding="0" cellspacing="0" border="0" style="background:{{lookPaper}}"><tr><td align="center" style="padding:36px 22px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px"><tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td><td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr></table>
<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>
<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">{{courseTitle}} is no longer offered</h1>
<p style="margin:0 0 14px">Hi {{userName}},</p>
<p style="margin:0 0 14px"><strong>{{courseTitle}}</strong> is no longer offered by <strong>{{orgName}}</strong>, so your subscription to it will end.</p>
<p style="margin:0 0 14px">You won't be charged for it again.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 8px"><tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">You keep access until</td><td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">{{accessUntil}}</td></tr></table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 28px"><tr><td class="l-btn" bgcolor="{{lookButton}}" style="background:{{lookButton}};border-radius:6px"><a href="{{manageUrl}}" class="l-btn" style="display:inline-block;padding:14px 26px;font-size:17px;line-height:1.2;font-weight:600;color:{{lookButtonInk}};text-decoration:none;border-radius:6px">Manage subscriptions</a></td></tr></table>
<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>
</td></tr></table></td></tr></table></body></html>$letter$,
  "text_body" = $text$Hi {{userName}},

{{courseTitle}} is no longer offered by {{orgName}}, so your subscription to it will end.

You keep access until: {{accessUntil}}
You won't be charged for it again.

Manage subscriptions: {{manageUrl}}

{{platformName}}$text$,
  "updated_at" = now()
WHERE "name" = 'course-no-longer-offered'
  AND "scope" = 'global'
  AND "deleted_at" IS NULL
  AND md5("subject" || chr(31) || "html_body" || chr(31) || "text_body") IN (
    'a17eee5bea88ec57bd832f50aa1d2ed5'
  );
