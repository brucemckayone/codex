/**
 * The ways to send a page, as the plain links they are: no account, no
 * counter, and nobody is told anything until one is pressed. Each carries its
 * title, the space's name and its public address, and nothing of who sends it.
 */
import * as m from '$paraglide/messages';

/** The page as anybody can open it: its address, with nothing after it. */
export function publicUrl(url: string): string {
  const { origin, pathname } = new URL(url);
  return origin + pathname;
}

export interface Sent {
  title: string;
  space: string;
  /** From {@link publicUrl}. */
  url: string;
}

export const titleOf = ({ title, space }: Sent): string =>
  m.drawn_share_text({ title, space });

export const textOf = (sent: Sent): string => `${titleOf(sent)}\n${sent.url}`;

export const whatsappHref = (sent: Sent): string =>
  `https://wa.me/?text=${encodeURIComponent(textOf(sent))}`;

/** `?&`: an iPhone reads what follows the `&`, everything else what follows the `?`. */
export const messagesHref = (sent: Sent): string =>
  `sms:?&body=${encodeURIComponent(textOf(sent))}`;

export const emailHref = (sent: Sent): string =>
  `mailto:?subject=${encodeURIComponent(titleOf(sent))}&body=${encodeURIComponent(textOf(sent))}`;
