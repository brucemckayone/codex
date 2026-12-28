/**
 * Who an email is from and how it looks: what a template may say of its
 * sender (the brand tokens), and the name before the address.
 *
 * A letter to a space's members is the space's own: its name, its logo, its
 * colours. The platform signs quietly at the foot. Every other email of a
 * space (to its team and its creators, about working with us) keeps our name,
 * with the space's logo and colour, and an email of no space is ours.
 */
import { schema } from '@codex/database';
import {
  emailLogoPath,
  lookIn,
  parseStoredOverrides,
} from '@codex/validation/pure';
import { eq } from 'drizzle-orm';
import { oneLine } from '../providers/mailbox';
import type { Database, NotificationsServiceConfig } from '../types';
import { BrandingCache } from './branding-cache';
import { letterDress } from './letter-dress';

export type BrandDefaults = Required<
  NonNullable<NotificationsServiceConfig['defaults']>
>;

/**
 * The emails a member gets from the space they are in. The last four are
 * about an account, and name a space only when we vouch for it: the auth
 * worker decides (`mayNameAccountEmails`), and gives no `organizationId` for
 * any other.
 */
const TO_MEMBERS: ReadonlySet<string> = new Set([
  'purchase-receipt',
  'subscription-created',
  'subscription-renewed',
  'payment-failed',
  'subscription-cancelled',
  'subscription-tier-price-change',
  'trial-ending-soon',
  'refund-processed',
  'purchase-access-restored',
  'course-no-longer-offered',
  'course-subscription-ended',
  'space-closing',
  'email-verification',
  'password-reset',
  'password-changed',
  'welcome',
]);

/** What a contact row holds until somebody writes an address of their own. */
const NOBODYS_ADDRESS = 'support@example.com';

export interface Letterhead {
  tokens: Record<string, string>;
  /** The name before the sender's address, or null for the platform's. */
  fromName: string | null;
}

interface LetterheadsConfig {
  db: Database;
  obs: { warn(message: string, metadata?: Record<string, unknown>): void };
  defaults: BrandDefaults;
  /** Where content-api answers anybody, for a logo's small copy; '' for no logo. */
  contentApiUrl: string;
}

export class Letterheads {
  private readonly cache = new BrandingCache(); // 5 minutes
  private readonly platform: Record<string, string>;

  constructor(private readonly config: LetterheadsConfig) {
    const { defaults } = config;
    this.platform = {
      ...defaults,
      contactUrl: mailto(defaults.supportEmail),
      poweredBy: '',
      ...letterDress({
        look: 'today',
        primaryColor: defaults.primaryColor,
        backgroundColor: null,
      }),
    };
  }

  async of(
    templateName: string,
    organizationId: string | null | undefined
  ): Promise<Letterhead> {
    const space = organizationId ? await this.space(organizationId) : null;
    if (!space) return { tokens: this.platform, fromName: null };
    if (TO_MEMBERS.has(templateName)) {
      return { tokens: space, fromName: space.platformName ?? null };
    }
    const { platformName } = this.config.defaults;
    return {
      tokens: { ...space, platformName, poweredBy: '' },
      fromName: null,
    };
  }

  /** One space's tokens; null when it cannot be read: the email goes out as ours. */
  private async space(
    organizationId: string
  ): Promise<Record<string, string> | null> {
    const cached = this.cache.get(organizationId);
    if (cached) return cached;
    try {
      const tokens = await this.read(organizationId);
      if (tokens) this.cache.set(organizationId, tokens);
      return tokens;
    } catch (error) {
      this.config.obs.warn('Failed to load branding', {
        organizationId,
        error,
      });
      return null;
    }
  }

  private async read(
    organizationId: string
  ): Promise<Record<string, string> | null> {
    const { organizations, brandingSettings, contactSettings } = schema;
    const [row] = await this.config.db
      .select({
        name: organizations.name,
        slug: organizations.slug,
        primaryColor: brandingSettings.primaryColorHex,
        backgroundColor: brandingSettings.backgroundColorHex,
        overrides: brandingSettings.tokenOverrides,
        logoPath: brandingSettings.logoR2Path,
        savedAt: brandingSettings.updatedAt,
        supportEmail: contactSettings.supportEmail,
      })
      .from(organizations)
      .leftJoin(
        brandingSettings,
        eq(brandingSettings.organizationId, organizations.id)
      )
      .leftJoin(
        contactSettings,
        eq(contactSettings.organizationId, organizations.id)
      )
      .where(eq(organizations.id, organizationId))
      .limit(1);
    if (!row) return null;

    const { defaults, contentApiUrl } = this.config;
    const primaryColor = row.primaryColor ?? defaults.primaryColor;
    const supportEmail =
      row.supportEmail && row.supportEmail !== NOBODYS_ADDRESS
        ? row.supportEmail
        : defaults.supportEmail;
    const logo =
      contentApiUrl && row.savedAt
        ? emailLogoPath(organizationId, {
            r2Path: row.logoPath,
            savedAt: row.savedAt,
          })
        : null;
    return {
      // A subject refuses markup, and that would lose the whole email.
      platformName:
        oneLine(row.name.replace(/[<>]/g, ' ')) || defaults.platformName,
      primaryColor,
      secondaryColor: defaults.secondaryColor,
      logoUrl: logo ? `${contentApiUrl}${logo}` : '',
      supportEmail,
      contactUrl: mailto(supportEmail),
      poweredBy: `Powered by ${defaults.platformName}`,
      ...letterDress({
        look: lookIn(row.slug, parseStoredOverrides(row.overrides)),
        primaryColor,
        backgroundColor: row.backgroundColor,
      }),
    };
  }
}

const mailto = (address: string): string =>
  address ? `mailto:${address}` : '';
