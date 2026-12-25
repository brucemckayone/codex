/**
 * How long each link we email works, in hours. The email says it and the link
 * is made with it, both from here, so the two can't part.
 */
export const LINK_HOURS = { confirmEmail: 24, resetPassword: 1 } as const;
