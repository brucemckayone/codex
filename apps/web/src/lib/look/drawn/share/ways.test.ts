/** What leaves with each way: the title, the space's name, the public address. */
import { describe, expect, it } from 'vitest';
import {
  emailHref,
  messagesHref,
  publicUrl,
  textOf,
  whatsappHref,
} from './ways';

const SENT = {
  title: 'Copal & Smoke: 100% “yours”',
  space: 'MARROW',
  url: 'https://marrow.test/content/copal',
};
const TEXT =
  'Copal & Smoke: 100% “yours”, on MARROW\nhttps://marrow.test/content/copal';

describe('the address', () => {
  it('has nothing after it: no choice, no place, nothing of who sends it', () => {
    expect(
      publicUrl('https://marrow.test/topics/healing?kind=audio&u=sam#search=x')
    ).toBe('https://marrow.test/topics/healing');
  });
});

describe('the ways', () => {
  it('carry the title, the space and the address, and nothing else', () => {
    expect(textOf(SENT)).toBe(TEXT);
    const whatsapp = new URL(whatsappHref(SENT));
    expect(whatsapp.origin + whatsapp.pathname).toBe('https://wa.me/');
    expect([...whatsapp.searchParams]).toEqual([['text', TEXT]]);
    expect(messagesHref(SENT)).toBe(`sms:?&body=${encodeURIComponent(TEXT)}`);
    const email = new URL(emailHref(SENT));
    expect(email.pathname).toBe('');
    expect([...email.searchParams]).toEqual([
      ['subject', 'Copal & Smoke: 100% “yours”, on MARROW'],
      ['body', TEXT],
    ]);
  });
});
