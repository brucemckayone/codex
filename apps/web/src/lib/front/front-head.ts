/**
 * The Front's head (Codex-4mxee.12.2; prototype H `frontHead`, D2 block 1):
 * the title, the description, the page's own address, the share picture
 * with its size and its words, a large card for X, one block of structured
 * data, and the world's poster preloaded for the screen's shape. PURE.
 *
 * All of it is in the first HTML, so in the edge's copy, and cleared with it.
 * Nothing is read for it that the page has not already read.
 *
 * The share picture (F1 decision 4, D2 decision 4): the first screen's own
 * picture, or the one the org picked when its world leads; with no picture at
 * all, the world's poster at 1200 by 630; the logo only when there is none of
 * these. Always an absolute address, as Open Graph needs.
 */
import { getShareImage } from '$lib/utils/image';
import {
  type FrontPlans,
  type FrontPortal,
  n,
  type TopPlan,
} from './front-model';

export interface FrontHeadInput {
  /** The org's own address, `https://<slug>.<apex>`, no path. */
  origin: string;
  name: string;
  /** The org's line under its name (its description). */
  line: string;
  logoUrl: string | null;
  headline: string;
  /** "Videos, recordings and guided portals" (`kindsLine`). */
  kinds: string;
  plan: TopPlan;
  /** The org's own Front picture (the still the page draws), its share JPEG and its words. */
  orgPicture: { src: string; share: string; alt: string } | null;
  /** The world's poster at share size, when one is baked for these colours. */
  posterShare: string | null;
  /** The poster's two shapes, for the preload. */
  poster: { wide: string; tall: string } | null;
  portals: readonly FrontPortal[];
  plans: FrontPlans | null;
  memberPortals: number;
  /** A portal's own address on the org's site. */
  portalHref: (p: FrontPortal) => string;
}

export interface FrontHeadImage {
  src: string;
  w?: number;
  h?: number;
  alt: string;
}

export interface FrontHead {
  title: string;
  description: string;
  url: string;
  image: FrontHeadImage | null;
  ld: Record<string, unknown>;
  preload: { href: string; media: string }[];
}

const SHARE_SIZE = { w: 1200, h: 630 };

/**
 * How a portal is had, for a search engine: its own price, or the membership
 * where a plan includes it. Otherwise no offer is made: it can be out before
 * anybody can have it, and "Free" would be as untrue as the membership's price.
 */
function offerOf(
  p: FrontPortal,
  monthly: string | null
): { offers?: Record<string, string> } {
  const at = (category: string, price: string) => ({
    offers: { '@type': 'Offer', category, price, priceCurrency: 'GBP' },
  });
  if (p.priceCents != null) return at('Paid', (p.priceCents / 100).toFixed(2));
  return p.onPlan && monthly ? at('Subscription', monthly) : {};
}

/** The share picture, by D2 decision 4's order. */
function shareImage(i: FrontHeadInput): FrontHeadImage | null {
  const pic = i.plan.media.pic;
  // The first screen's own picture: its largest still. The org's own picture
  // is its share JPEG, made for exactly this.
  if (pic && i.orgPicture && pic.src === i.orgPicture.src) {
    return { src: i.orgPicture.share, alt: i.orgPicture.alt };
  }
  if (pic) {
    const share = getShareImage(pic.src);
    return { src: share.url, w: share.width, h: share.height, alt: pic.alt };
  }
  if (i.orgPicture) return { src: i.orgPicture.share, alt: i.orgPicture.alt };
  if (i.posterShare) {
    return {
      src: i.posterShare,
      ...SHARE_SIZE,
      alt: `${i.name}: ${i.headline}`,
    };
  }
  return i.logoUrl ? { src: i.logoUrl, alt: i.name } : null;
}

export function frontHead(i: FrontHeadInput): FrontHead {
  // The name alone when the headline is the name (an org with no words of its own).
  const both = `${i.name}: ${i.headline}`;
  const title = i.headline !== i.name && both.length <= 60 ? both : i.name;
  const description =
    `${i.line} ${i.kinds ? `${i.kinds}.` : ''} Free once you join.`
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
  const url = `${i.origin}/`;
  const abs = (u: string) => new URL(u, url).href;
  const image = shareImage(i);
  const monthly = i.plans ? (i.plans.monthlyCents / 100).toFixed(2) : null;
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${url}#org`,
        name: i.name,
        url,
        ...(i.logoUrl ? { logo: abs(i.logoUrl) } : {}),
        ...(i.line ? { description: i.line } : {}),
      },
      {
        '@type': 'WebSite',
        '@id': `${url}#site`,
        url,
        name: i.name,
        publisher: { '@id': `${url}#org` },
      },
      ...i.portals.slice(0, 10).map((p) => ({
        '@type': 'Course',
        name: p.title,
        description: p.desc || `A guided portal in ${n(p.stages, 'stage')}.`,
        url: abs(i.portalHref(p)),
        provider: { '@id': `${url}#org` },
        hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'Online' },
        ...offerOf(p, monthly),
      })),
      ...(monthly
        ? [
            {
              '@type': 'Product',
              name: `${i.name} membership`,
              brand: { '@id': `${url}#org` },
              description: i.memberPortals
                ? "Everything in the library, and the members' portals."
                : 'Everything in the library.',
              offers: {
                '@type': 'Offer',
                price: monthly,
                priceCurrency: 'GBP',
                priceSpecification: {
                  '@type': 'UnitPriceSpecification',
                  price: monthly,
                  priceCurrency: 'GBP',
                  billingDuration: 'P1M',
                },
              },
            },
          ]
        : []),
    ],
  };
  // The world's poster, when it is the first screen's ground: preloaded, one
  // shape per orientation, never both.
  const preload =
    i.plan.poster && i.poster
      ? [
          { href: i.poster.tall, media: '(orientation: portrait)' },
          { href: i.poster.wide, media: '(orientation: landscape)' },
        ]
      : [];
  return {
    title,
    description,
    url,
    image: image ? { ...image, src: abs(image.src) } : null,
    ld,
    preload,
  };
}
