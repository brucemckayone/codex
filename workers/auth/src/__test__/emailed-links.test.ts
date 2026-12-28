/**
 * Where the links in our emails open. The address comes from a request anybody
 * can send, so most of this is what they must not do with it.
 */
import { describe, expect, it } from 'vitest';
import {
  confirmationLink,
  newPasswordLink,
  welcomeLinks,
} from '../emailed-links';

const LIVE = 'https://revelations.studio';

/** A request that says it came from this address, or says nothing. */
const asking = (from: string | null) =>
  new Request('https://auth.revelations.studio/api/auth/sign-up/email', {
    headers: from === null ? {} : { 'X-Joined-From': from },
  });
/** The link made for a sign up that said it came from this address. */
const linkFor = (from: string | null, webAppUrl = LIVE) =>
  confirmationLink(webAppUrl, 'a token', asking(from));
const newPasswordFor = (from: string | null, webAppUrl = LIVE) =>
  newPasswordLink(webAppUrl, 'a token', asking(from));
const PLATFORM = `${LIVE}/verify-email?token=a+token`;
const NEW_PASSWORD = `${LIVE}/reset-password?token=a+token`;

describe('the confirmation link opens where the person joined', () => {
  it('on the space, with the page they were on and its choices', () => {
    const page = '/pricing?tierId=7f1c&billingInterval=year';
    const link = new URL(
      linkFor(
        `https://marrow.revelations.studio/verify-email?redirect=${encodeURIComponent(page)}`
      )
    );
    expect(link.origin).toBe('https://marrow.revelations.studio');
    expect(link.pathname).toBe('/verify-email');
    expect(link.searchParams.get('token')).toBe('a token');
    expect(link.searchParams.get('redirect')).toBe(page);
  });

  it('on the space, from nowhere in particular', () => {
    expect(linkFor('https://marrow.revelations.studio/verify-email')).toBe(
      'https://marrow.revelations.studio/verify-email?token=a+token'
    );
  });

  it('on the platform, or the creators pages, for somebody who joined there', () => {
    expect(linkFor(`${LIVE}/verify-email?redirect=/explore`)).toBe(
      `${PLATFORM}&redirect=%2Fexplore`
    );
    expect(linkFor('https://creators.revelations.studio/verify-email')).toBe(
      'https://creators.revelations.studio/verify-email?token=a+token'
    );
  });

  it('on a copy of the app at another port, on a computer of ours', () => {
    expect(
      linkFor('http://marrow.lvh.me:3010/verify-email', 'http://lvh.me:3000')
    ).toBe('http://marrow.lvh.me:3010/verify-email?token=a+token');
    expect(
      linkFor(
        'http://marrow.192.168.1.7.nip.io:3000/verify-email',
        'http://192.168.1.7.nip.io:3000'
      )
    ).toBe('http://marrow.192.168.1.7.nip.io:3000/verify-email?token=a+token');
  });
});

describe('the link for a new password opens where it was asked for', () => {
  it('on the space, with the token and nothing else', () => {
    const asked =
      'https://marrow.revelations.studio/reset-password?redirect=/x';
    expect(newPasswordFor(asked)).toBe(
      'https://marrow.revelations.studio/reset-password?token=a+token'
    );
  });

  it('on the platform, for somebody who asked there', () => {
    expect(newPasswordFor(`${LIVE}/reset-password`)).toBe(NEW_PASSWORD);
  });
});

describe('both links open on the platform for anything else', () => {
  it('when nothing was said, or there was no request', () => {
    expect(linkFor(null)).toBe(PLATFORM);
    expect(confirmationLink(LIVE, 'a token', undefined)).toBe(PLATFORM);
    expect(newPasswordFor(null)).toBe(NEW_PASSWORD);
    expect(newPasswordLink(LIVE, 'a token', undefined)).toBe(NEW_PASSWORD);
  });

  it.each([
    'https://elsewhere.example/verify-email',
    'https://revelations.studio.elsewhere.example/verify-email',
    'https://elsewhere.example/revelations.studio',
    'https://marrow.revelations.studio@elsewhere.example/verify-email',
    'https://elsewhere.example\\.revelations.studio/verify-email',
    'https://xrevelations.studio/verify-email',
    // Ours, and not a space.
    'https://auth.revelations.studio/verify-email',
    'https://content-api.revelations.studio/verify-email',
    'https://a.marrow.revelations.studio/verify-email',
    // Another of our sites: its people are not these.
    'https://marrow-staging.revelations.studio/verify-email',
    'https://marrow.dev.revelations.studio/verify-email',
    'http://marrow.lvh.me:3000/verify-email',
    // Not as this site is reached.
    'http://marrow.revelations.studio/verify-email',
    'https://marrow.revelations.studio:8443/verify-email',
    'javascript:alert(1)',
    '/verify-email',
    'nonsense',
  ])('%s', (from) => {
    expect(linkFor(from)).toBe(PLATFORM);
    expect(newPasswordFor(from)).toBe(NEW_PASSWORD);
  });

  it('keeps the space and drops a page that is not one of its own', () => {
    for (const page of [
      'https://elsewhere.example/x',
      '//elsewhere.example/x',
      '/\\elsewhere.example/x',
      '/.//elsewhere.example/x',
      '/login?redirect=/login',
    ]) {
      expect(
        linkFor(
          `https://marrow.revelations.studio/verify-email?redirect=${encodeURIComponent(page)}`
        )
      ).toBe('https://marrow.revelations.studio/verify-email?token=a+token');
    }
  });

  it('takes no name, password or path from the address', () => {
    expect(
      linkFor('https://sam:secret@marrow.revelations.studio/content/x#there')
    ).toBe('https://marrow.revelations.studio/verify-email?token=a+token');
    expect(
      newPasswordFor('https://sam:secret@marrow.revelations.studio/x#there')
    ).toBe('https://marrow.revelations.studio/reset-password?token=a+token');
  });
});

describe("the welcome's links", () => {
  const welcomed = (from: string | null) => welcomeLinks(LIVE, asking(from));
  const ON_PLATFORM = { loginUrl: `${LIVE}/login`, exploreUrl: LIVE };

  it.each([
    'marrow',
    'yoga-studio',
  ])('lead to the space the email was confirmed on: %s', (slug) => {
    const space = `https://${slug}.revelations.studio`;
    expect(welcomed(`${space}/`)).toEqual({
      loginUrl: `${space}/login`,
      exploreUrl: space,
    });
  });

  it.each([
    ['nothing was said', null],
    ['the platform itself', `${LIVE}/`],
    [
      "somebody else's address",
      'https://marrow.revelations.studio.evil.example/',
    ],
    ['one of our own workers', 'https://auth.revelations.studio/'],
    ['no address at all', 'marrow'],
  ])('lead to the platform: %s', (_, from) => {
    expect(welcomed(from)).toEqual(ON_PLATFORM);
  });
});
