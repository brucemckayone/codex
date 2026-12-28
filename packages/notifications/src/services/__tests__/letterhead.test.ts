/**
 * Whose name, logo and colours an email carries: the space's own on a letter
 * to its members, ours on every other.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmailProvider } from '../../providers/types';
import type { Database } from '../../types';
import { Letterheads } from '../letterhead';
import { NotificationsService } from '../notifications-service';

vi.mock('../notification-preferences-service', () => ({
  NotificationPreferencesService: class {
    hasOptedOut = vi.fn().mockResolvedValue(false);
  },
}));

const SPACE = 'b0f8a5de-3a58-4f0f-9f6a-2f8f5b1c7e11';
const CONTENT_API = 'https://content-api.example.com';
const MARROW = {
  name: 'MARROW',
  slug: 'of-blood-and-bones',
  primaryColor: '#7a1f1f',
  backgroundColor: '#1C1917',
  overrides: '{"org-look":"drawn"}',
  logoPath: `logos/${SPACE}/logo.png`,
  savedAt: new Date('2026-12-28T10:00:00Z'),
  supportEmail: 'hello@marrow.example',
};
const STILL_WATER = {
  ...MARROW,
  name: 'Still Water',
  slug: 'still-water',
  primaryColor: '#2563eb',
  backgroundColor: null,
  overrides: null,
};

const row = vi.fn();
const findMany = vi.fn();
const chain = {
  from: () => chain,
  leftJoin: () => chain,
  where: () => chain,
  limit: row,
};
const select = vi.fn(() => chain);
const db = {
  query: { emailTemplates: { findMany } },
  select,
  insert: () => ({ values: () => ({ returning: async () => [{ id: 'a' }] }) }),
  update: () => ({ set: () => ({ where: async () => [] }) }),
} as unknown as Database;
const send = vi.fn();

const service = () =>
  new NotificationsService({
    db,
    environment: 'test',
    emailProvider: { name: 'mock', send } as unknown as EmailProvider,
    fromEmail: 'noreply@example.com',
    fromName: 'Revelations',
    contentApiUrl: CONTENT_API,
  });

const TOKENS = [
  'platformName',
  'logoUrl',
  'supportEmail',
  'contactUrl',
  'poweredBy',
  'primaryColor',
  'lookPaper',
  'lookButton',
  'lookButtonInk',
  'lookPaperDark',
  'lookFont',
];
/** Sends one and says what it carried: every token, its subject and its sender. */
async function sent(
  templateName: string,
  space: Record<string, unknown> | null,
  organizationId: string | null = SPACE
) {
  row.mockResolvedValue(space ? [space] : []);
  findMany.mockResolvedValue([
    {
      name: templateName,
      scope: 'global',
      subject: 'From {{platformName}}',
      htmlBody: TOKENS.map((token) => `${token}=[{{${token}}}]`).join('\n'),
      textBody: '{{platformName}}',
    },
  ]);
  await service().sendEmail({
    to: 'sam@example.com',
    templateName,
    organizationId,
    data: { userName: 'Sam' },
  });
  const [message, from] = send.mock.lastCall ?? [];
  const tokens = Object.fromEntries(
    [...message.html.matchAll(/(\w+)=\[(.*)\]/g)].map(([, k, v]) => [k, v])
  );
  return { tokens, from, subject: message.subject, text: message.text };
}

// A template with no data schema of its own takes any data.
const LETTER = 'trial-ending-soon';

beforeEach(() => {
  vi.clearAllMocks();
  send.mockResolvedValue({ success: true, messageId: '1' });
});

describe('a letter to a member of a space', () => {
  it('is from the space, in its name, colours and logo', async () => {
    const { tokens, from, subject, text } = await sent(LETTER, MARROW);
    expect(from).toEqual({ email: 'noreply@example.com', name: 'MARROW' });
    expect(subject).toBe('From MARROW');
    expect(text).toBe('MARROW');
    expect(tokens).toMatchObject({
      platformName: 'MARROW',
      supportEmail: 'hello@marrow.example',
      contactUrl: 'mailto:hello@marrow.example',
      poweredBy: 'Powered by Revelations',
      lookPaper: '#f4e8d2',
      lookButton: '#a80d14',
      lookPaperDark: '#1a0304',
      logoUrl: `${CONTENT_API}/api/content/public/email-logo/${SPACE}/${(
        MARROW.savedAt.getTime() / 1000
      ).toString(36)}.png`,
    });
    expect(tokens.lookFont).toContain('Georgia');
  });

  it('is every letter we have for one, and no other email', async () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const { MEMBER_LETTERS } = await import(
      path.resolve(here, '../../../../database/scripts/member-letters.ts')
    );
    row.mockResolvedValue([MARROW]);
    const letterheads = new Letterheads({
      db,
      obs: { warn: vi.fn() },
      contentApiUrl: CONTENT_API,
      defaults: {
        platformName: 'Revelations',
        primaryColor: '#000000',
        secondaryColor: '#ffffff',
        supportEmail: 'support@revelations.studio',
        logoUrl: '',
      },
    });
    const fromOf = async (name: string) =>
      (await letterheads.of(name, SPACE)).fromName;
    for (const name of Object.keys(MEMBER_LETTERS)) {
      expect(await fromOf(name), name).toBe('MARROW');
    }
    for (const name of [
      'org-member-invitation',
      'member-removed',
      'removed-from-organisation',
      'payout-released',
      'new-sale',
      'agreement-accepted',
      'ownership-offered',
    ]) {
      expect(await fromOf(name), name).toBeNull();
    }
  });

  it('wears the drawn look only where the space may choose it and did', async () => {
    const plain = { lookPaper: '#ffffff', lookPaperDark: '#15171b' };
    for (const space of [
      { ...MARROW, slug: 'another-space' },
      { ...MARROW, overrides: '{"org-look":"today"}' },
      { ...MARROW, overrides: 'not json' },
    ]) {
      const { tokens } = await sent(LETTER, space);
      expect(tokens).toMatchObject({ ...plain, lookButton: '#7a1f1f' });
    }
  });

  it('keeps its paper only where the words read on it', async () => {
    const on = async (backgroundColor: string | null) =>
      (await sent(LETTER, { ...STILL_WATER, backgroundColor })).tokens
        .lookPaper;
    expect(await on('#fbf6ec')).toBe('#fbf6ec');
    expect(await on('#1C1917')).toBe('#ffffff');
    expect(await on('#9aa7b0')).toBe('#ffffff');
    expect(await on('red')).toBe('#ffffff');
  });

  it('asks for no logo that no small copy can be made of', async () => {
    for (const logoPath of [null, `logos/${SPACE}/logo.svg`, 'logos/x/logo']) {
      const { tokens } = await sent(LETTER, { ...MARROW, logoPath });
      expect(tokens.logoUrl).toBe('');
    }
    for (const kind of ['jpg', 'webp']) {
      const logoPath = `logos/${SPACE}/logo.${kind}`;
      const { tokens } = await sent(LETTER, { ...MARROW, logoPath });
      expect(tokens.logoUrl).toMatch(/\.png$/);
    }
  });

  it('gives our address where the space has written none', async () => {
    for (const supportEmail of [null, 'support@example.com']) {
      const { tokens } = await sent(LETTER, { ...MARROW, supportEmail });
      expect(tokens.supportEmail).toBe('support@revelations.studio');
    }
  });

  it.each([
    ['markup', 'Bones <b>& Blood</b>', 'Bones b & Blood /b'],
    [
      'a line break',
      'Bones\r\nBcc: you@example.com',
      'Bones Bcc: you@example.com',
    ],
    ['nothing but marks', ' <> \n', 'Revelations'],
  ])('is not lost for a name with %s in it', async (_what, name, said) => {
    const { from, subject } = await sent(LETTER, { ...MARROW, name });
    expect(subject).toBe(`From ${said}`);
    expect(from.name).toBe(said);
  });

  it('still goes out, as ours, when the space cannot be read', async () => {
    row.mockRejectedValue(new Error('down'));
    findMany.mockResolvedValue([
      {
        name: LETTER,
        scope: 'global',
        subject: '{{platformName}}',
        htmlBody: 'x',
        textBody: 'x',
      },
    ]);
    await service().sendEmail({
      to: 'sam@example.com',
      templateName: LETTER,
      organizationId: SPACE,
      data: {},
    });
    expect(send.mock.lastCall?.[0].subject).toBe('Revelations');
    expect(send.mock.lastCall?.[1].name).toBe('Revelations');
  });
});

describe('every other email', () => {
  it('to the team or the creators of a space is ours, with its logo and colour', async () => {
    for (const name of ['agreement-reminder', 'payout-note', 'team-note']) {
      const { tokens, from } = await sent(name, MARROW);
      expect(from.name).toBe('Revelations');
      expect(tokens).toMatchObject({
        platformName: 'Revelations',
        poweredBy: '',
        primaryColor: '#7a1f1f',
      });
      expect(tokens.logoUrl).toContain('/email-logo/');
    }
  });

  it('of no space is ours altogether, and reads no space', async () => {
    const { tokens, from } = await sent(LETTER, MARROW, null);
    expect(from.name).toBe('Revelations');
    expect(tokens).toMatchObject({
      platformName: 'Revelations',
      logoUrl: '',
      poweredBy: '',
      lookPaper: '#ffffff',
      lookButton: '#000000',
      lookButtonInk: '#ffffff',
    });
    expect(select).not.toHaveBeenCalled();
  });
});
