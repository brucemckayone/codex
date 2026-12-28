/**
 * The letters a space's members get: its paper, its name beside its logo, the
 * words, one button and a quiet foot. The seed writes them, and the tests of
 * @codex/notifications render them.
 *
 * The `look…` tokens are the space's own colours, by day and in the dark
 * (`letterDress` in @codex/notifications); without a space they are ours.
 * What matters is written on each element, since some mail programs drop the
 * styles in the head. Those are left for the dark, in the programs that ask.
 *
 * The logo has no words of its own: the name stands beside it. A space
 * without one leaves the name alone (`emptyPicturesToWords`).
 */
interface Letter {
  title: string;
  /** What it says, a paragraph each. */
  says: string[];
  /** Name and value, a line each. */
  details?: [name: string, value: string][];
  /** Its words, and the token its address is in. */
  button?: [words: string, link: string];
  /** What it says after the button. */
  after?: string[];
}

const paragraph = (words: string) => `<p style="margin:0 0 14px">${words}</p>`;

const table = (style: string, rows: string, width = '') =>
  `<table role="presentation"${width} cellpadding="0" cellspacing="0" border="0" style="${style}">${rows}</table>`;
const FULL = ' width="100%"';

const detail = ([name, value]: [string, string]) =>
  `<tr><td class="l-soft l-line" style="padding:11px 16px 11px 0;border-top:1px solid {{lookLine}};font-size:15px;color:{{lookSoft}};vertical-align:top">${name}</td>` +
  `<td class="l-ink l-line" align="right" style="padding:11px 0;border-top:1px solid {{lookLine}};font-size:17px;color:{{lookInk}}">${value}</td></tr>`;

const button = ([words, link]: [string, string]) =>
  table(
    'margin:26px 0 28px',
    `<tr><td class="l-btn" bgcolor="{{lookButton}}" style="background:{{lookButton}};border-radius:6px"><a href="{{${link}}}" class="l-btn" style="display:inline-block;padding:14px 26px;font-size:17px;line-height:1.2;font-weight:600;color:{{lookButtonInk}};text-decoration:none;border-radius:6px">${words}</a></td></tr>`
  );

const DARK = [
  '.l-paper{background:{{lookPaperDark}}!important}',
  '.l-ink{color:{{lookInkDark}}!important}',
  '.l-soft,.l-soft a{color:{{lookSoftDark}}!important}',
  '.l-head{color:{{lookHeadingDark}}!important}',
  '.l-line{border-color:{{lookLineDark}}!important}',
  '.l-btn{background:{{lookButtonDark}}!important;color:{{lookButtonInkDark}}!important}',
].join('');

const HEAD = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){${DARK}}</style></head>`;

const NAME = table(
  'margin:0 0 22px',
  '<tr><td style="vertical-align:middle"><img src="{{logoUrl}}" alt="" height="60" style="display:block;height:60px;width:auto;border:0;padding-right:14px"></td>' +
    '<td class="l-head" style="vertical-align:middle;font-family:{{lookFont}};font-size:21px;line-height:1.2;letter-spacing:.06em;color:{{lookHeading}}">{{platformName}}</td></tr>'
);

const FOOT =
  '<p class="l-soft l-line" style="margin:34px 0 0;padding-top:18px;border-top:1px solid {{lookLine}};font-size:14px;line-height:1.6;color:{{lookSoft}}">{{platformName}}, <a href="mailto:{{supportEmail}}" style="color:{{lookSoft}}">{{supportEmail}}</a><br>{{poweredBy}}</p>';

function letter(of: Letter): string {
  const words = [
    NAME,
    '<div class="l-line" style="border-top:2px solid {{lookHeading}};font-size:0;line-height:0;height:0;width:56px">&nbsp;</div>',
    `<h1 class="l-head" style="margin:26px 0 18px;font-family:{{lookFont}};font-size:31px;line-height:1.18;font-weight:{{lookWeight}};color:{{lookHeading}}">${of.title}</h1>`,
    ...['Hi {{userName}},', ...of.says].map(paragraph),
    of.details &&
      table('margin:22px 0 8px', of.details.map(detail).join(''), FULL),
    of.button && button(of.button),
    ...(of.after ?? []).map(paragraph),
    FOOT,
  ];
  const column = table(
    'max-width:540px',
    `<tr><td align="left" class="l-ink" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:{{lookInk}}">\n${words.filter(Boolean).join('\n')}\n</td></tr>`,
    FULL
  );
  const page = `<tr><td align="center" style="padding:36px 22px 40px">${column}</td></tr>`;
  return `${HEAD}<body class="l-paper" style="margin:0;padding:0;background:{{lookPaper}}">${table('background:{{lookPaper}}', page, `${FULL} bgcolor="{{lookPaper}}" class="l-paper"`)}</body></html>`;
}

/** Every letter to a member, by its template's name. */
export const MEMBER_LETTERS = {
  'email-verification': letter({
    title: 'Verify your email',
    says: [
      'Welcome to {{platformName}}! Please verify your email address by clicking the button below:',
    ],
    button: ['Verify Email', 'verificationUrl'],
    after: [
      'This link expires in {{expiryHours}} hours.',
      "If you didn't create an account, you can safely ignore this email.",
    ],
  }),
  'password-reset': letter({
    title: 'Reset your password',
    says: [
      'We received a request to reset your password for your {{platformName}} account. Click the button below to choose a new password:',
    ],
    button: ['Reset Password', 'resetUrl'],
    after: [
      'You can use this link once, and it stops working after {{expiryHours}} hour.',
      "If you didn't request this change, you can safely ignore this email. Your password will remain unchanged.",
    ],
  }),
  'password-changed': letter({
    title: 'Password Changed',
    says: [
      'This is a confirmation that the password for your {{platformName}} account has been successfully changed.',
      "If you didn't make this change, please contact our support team immediately:",
      '<a href="mailto:{{supportEmail}}" class="l-ink" style="color:{{lookInk}}">{{supportEmail}}</a>',
    ],
  }),
  'purchase-receipt': letter({
    title: 'Thank you for your purchase!',
    says: ['Your purchase was successful. Here are your order details:'],
    details: [
      ['Item', '{{contentTitle}}'],
      ['Amount', '{{priceFormatted}}'],
      ['Date', '{{purchaseDate}}'],
    ],
    button: ['Access Content', 'contentUrl'],
    after: [
      'If you have any questions, please contact our support team at {{supportEmail}}.',
    ],
  }),
  'subscription-created': letter({
    title: 'Subscription Confirmed',
    says: ['Your subscription has been set up successfully.'],
    details: [
      ['Plan', '{{planName}}'],
      ['Amount', '{{priceFormatted}} / {{billingInterval}}'],
      ['Next billing date', '{{nextBillingDate}}'],
    ],
    button: ['Manage Subscription', 'manageUrl'],
  }),
  'subscription-renewed': letter({
    title: 'Subscription Renewed',
    says: ['Your subscription has been renewed.'],
    details: [
      ['Plan', '{{planName}}'],
      ['Amount charged', '{{priceFormatted}}'],
      ['Billing date', '{{billingDate}}'],
      ['Next billing date', '{{nextBillingDate}}'],
    ],
    button: ['Manage Subscription', 'manageUrl'],
  }),
  'payment-failed': letter({
    title: 'Payment Failed',
    says: [
      'We were unable to process your payment of <strong>{{priceFormatted}}</strong> for <strong>{{planName}}</strong>.',
      "We'll retry on <strong>{{retryDate}}</strong>. Please update your payment method to avoid interruption.",
    ],
    button: ['Update Payment Method', 'updatePaymentUrl'],
  }),
  'subscription-cancelled': letter({
    title: 'Subscription Cancelled',
    says: [
      'Your subscription to <strong>{{planName}}</strong> has been cancelled.',
      "You'll still have access until <strong>{{accessEndDate}}</strong>.",
      'Changed your mind?',
    ],
    button: ['Resubscribe', 'resubscribeUrl'],
  }),
  'subscription-tier-price-change': letter({
    title: 'Subscription Price Update',
    says: [
      "We're writing to let you know that the price of your <strong>{{planName}}</strong> subscription is changing from <strong>{{effectiveDate}}</strong>.",
    ],
    details: [
      ['Current price', '{{oldPriceFormatted}} / {{billingInterval}}'],
      ['New price', '{{newPriceFormatted}} / {{billingInterval}}'],
      ['Effective from', '{{effectiveDate}}'],
    ],
    button: ['Manage Subscription', 'manageUrl'],
    after: [
      "No action is needed if you're happy to continue — your subscription renews at the new price from {{effectiveDate}}. Renewals before then stay at your current price.",
      "If you'd prefer not to continue at the new price, you can cancel any time before <strong>{{effectiveDate}}</strong> from your subscription management page.",
    ],
  }),
  'refund-processed': letter({
    title: 'Refund Processed',
    says: ['Your refund has been processed. {{accessNote}}'],
    details: [
      ['Item', '{{contentTitle}}'],
      ['Refund amount', '{{refundAmount}}'],
      ['Original amount', '{{originalAmount}}'],
      ['Refund date', '{{refundDate}}'],
    ],
    after: [
      'The refund should appear on your statement within 5-10 business days.',
    ],
  }),
  'purchase-access-restored': letter({
    title: 'Your access is back',
    says: [
      'Your bank has confirmed your payment for <strong>{{contentTitle}}</strong>, {{accessSentence}}',
    ],
    details: [
      ['Item', '{{contentTitle}}'],
      ['Amount', '{{amount}}'],
      ['Paid', '{{paidOn}}'],
    ],
    button: ['{{buttonLabel}}', 'itemUrl'],
  }),
  welcome: letter({
    title: 'Welcome!',
    says: [
      'Welcome to {{platformName}}! Your email has been verified and your account is ready.',
    ],
    button: ['Start Exploring', 'exploreUrl'],
    after: [
      'You can also <a href="{{loginUrl}}" class="l-ink" style="color:{{lookInk}}">sign in here</a> at any time.',
    ],
  }),
  'course-no-longer-offered': letter({
    title: '{{courseTitle}} is no longer offered',
    says: [
      '<strong>{{courseTitle}}</strong> is no longer offered by <strong>{{orgName}}</strong>, so your subscription to it will end.',
      "You won't be charged for it again.",
    ],
    details: [['You keep access until', '{{accessUntil}}']],
    button: ['Manage subscriptions', 'manageUrl'],
  }),
  'course-subscription-ended': letter({
    title: 'Your subscription has ended',
    says: [
      "Your subscription to <strong>{{courseTitle}}</strong> has ended. You won't be charged for it again.",
      "It can't be bought by subscription at the moment. See what else <strong>{{orgName}}</strong> has.",
    ],
    button: ['Visit {{orgName}}', 'spaceUrl'],
  }),
  // No button: there is nowhere left to go. The code composes `moneySentence`.
  'space-closing': letter({
    title: '{{orgName}} is closing',
    says: [
      '<strong>{{orgName}}</strong> is closing, so your plan has ended. What came with it can no longer be opened.',
      '{{moneySentence}}',
    ],
    details: [
      ['Your plan', '{{planName}}'],
      ['Ended on', '{{endedOn}}'],
    ],
    after: [
      'If something here isn\'t right, write to <a href="mailto:{{supportEmail}}" class="l-ink" style="color:{{lookInk}}">{{supportEmail}}</a>.',
    ],
  }),
} as const;
