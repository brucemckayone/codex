import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mailbox } from '../mailbox';
import { ResendProvider } from '../resend-provider';

const send = vi.hoisted(() => vi.fn());
vi.mock('resend', () => ({
  Resend: class {
    emails = { send };
  },
}));

const AT = 'noreply@example.com';

describe('mailbox', () => {
  it.each([
    ['MARROW', `MARROW <${AT}>`],
    ['Revelations', `Revelations <${AT}>`],
    ['Bones & Blood', `Bones & Blood <${AT}>`],
    ['Bones, Blood & Co', `"Bones, Blood & Co" <${AT}>`],
    ['The "Quiet" Room', `"The \\"Quiet\\" Room" <${AT}>`],
    ['Back\\slash', `"Back\\\\slash" <${AT}>`],
    ['a <b@c.d>', `"a <b@c.d>" <${AT}>`],
    ['Studio L.', `"Studio L." <${AT}>`],
    ['Bones\r\nBcc: you@example.com', `"Bones Bcc: you@example.com" <${AT}>`],
    ['Bones\u2028Blood', `Bones Blood <${AT}>`],
    ['\u202Ematerial', `material <${AT}>`],
    ['Søren Ångström', `Søren Ångström <${AT}>`],
    ['静かな水', `静かな水 <${AT}>`],
    ['Still 🌊 Water', `"Still 🌊 Water" <${AT}>`],
    ['', AT],
    [' \n ', AT],
    [undefined, AT],
  ])('%j', (name, said) => {
    expect(mailbox(AT, name)).toBe(said);
  });
});

describe('ResendProvider', () => {
  beforeEach(() => {
    send.mockReset().mockResolvedValue({ data: { id: '1' }, error: null });
  });

  it('writes both addresses that way', async () => {
    await new ResendProvider('key').send(
      {
        to: 'a@example.com',
        toName: 'Li, Sam',
        subject: 's',
        html: 'h',
        text: 't',
      },
      { email: AT, name: 'Bones, Blood & Co' }
    );
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: `"Bones, Blood & Co" <${AT}>`,
        to: '"Li, Sam" <a@example.com>',
      })
    );
  });
});
