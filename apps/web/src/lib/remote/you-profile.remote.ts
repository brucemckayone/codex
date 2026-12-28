/**
 * Your profile on the You page (Codex-4mxee.10.7; home-you round U1,
 * kit/you.js `profileHead`, `accountRows`): your name and picture, saved
 * together, and your password, changed in place.
 *
 * NAME AND PICTURE: one form, one Save. The picture is added, changed or
 * removed first (identity-api's avatar routes), then the name
 * (`PATCH /api/user/profile` with `displayName` ONLY: Account › Profile's
 * form sends every field, and its blanks would clear a username, bio or
 * links the You page never shows). The name is the Revelations account's,
 * the same on every org.
 *
 * PASSWORD: BetterAuth's own `POST /api/auth/change-password` on the auth
 * worker, with the session forwarded and the browser's Origin (BetterAuth's
 * trustedOrigins check, as sign-in does). "Sign me out on my other devices"
 * makes BetterAuth end every session and start a new one: its token comes
 * back, and becomes this browser's cookie, so the person stays signed in
 * here. A wrong current password is BetterAuth's `INVALID_PASSWORD`. The auth
 * worker limits the path (BETTERAUTH_RATE_LIMITED_PATHS, counted on the
 * session forwarded): its 429 is "busy".
 */
import {
  BETTERAUTH_CHANGE_PASSWORD_PATH,
  COOKIES,
  HEADERS,
  MIME_TYPES,
} from '@codex/constants';
import { getCookieConfig } from '@codex/urls';
import {
  MAX_IMAGE_SIZE_BYTES,
  SUPPORTED_IMAGE_MIME_TYPES,
  z,
} from '@codex/validation';
import { form, getRequestEvent } from '$app/server';
import { logger } from '$lib/observability';
import {
  buildAuthForwardingCookie,
  createServerApi,
  serverApiUrl,
} from '$lib/server/api';
import { extractSessionToken } from '$lib/server/auth-utils';
import { invalidateCache } from '$lib/server/cache';
import { passwordChangedAt } from '$lib/server/joining';
import { PASSWORD_MIN } from '$lib/you/password';

const PASSWORD_MAX = 128;

const profileSchema = z.object({
  name: z.string().trim().min(1).max(255),
  /** An empty file input submits a file of no bytes: no new picture. */
  avatar: z
    .instanceof(File)
    .refine(
      (file) =>
        file.size === 0 ||
        !file.type ||
        SUPPORTED_IMAGE_MIME_TYPES.has(file.type),
      'Use a JPG, PNG, WebP or GIF image.'
    )
    .refine(
      (file) => file.size <= MAX_IMAGE_SIZE_BYTES,
      'The picture is too large.'
    )
    .optional(),
  removeAvatar: z.boolean().optional(),
});

export type ProfileSaveResult = { ok: true } | { ok: false };

/**
 * Save the name and picture from You. A form(), not a command(): the picture
 * is a File, which devalue cannot carry, so the browser submits the form as
 * multipart FormData and the server reads the File from it.
 */
export const saveYourProfile = form(
  profileSchema,
  async ({ name, avatar, removeAvatar }): Promise<ProfileSaveResult> => {
    const { platform, cookies, locals } = getRequestEvent();
    if (!locals.user) return { ok: false };
    const api = createServerApi(platform, cookies);
    try {
      if (removeAvatar) {
        await api.account.deleteAvatar();
      } else if (avatar && avatar.size > 0) {
        await api.account.uploadAvatar(avatar);
      }
      await api.account.updateProfile({ displayName: name });
      await invalidateCache(platform, locals.user.id);
      return { ok: true };
    } catch (error) {
      logger.warn('You: the profile was not saved', {
        reason: error instanceof Error ? error.message : String(error),
      });
      return { ok: false };
    }
  }
);

const passwordSchema = z.object({
  // `_` names are never sent back into the form on a failure.
  _currentPassword: z.string().min(1).max(PASSWORD_MAX),
  _newPassword: z.string().min(PASSWORD_MIN).max(PASSWORD_MAX),
  signOutOthers: z.boolean().optional(),
});

export type PasswordChangeResult =
  | { ok: true }
  | { ok: false; why: 'wrong' | 'short' | 'busy' | 'failed' };

export const changeYourPassword = form(
  passwordSchema,
  async ({
    _currentPassword,
    _newPassword,
    signOutOthers,
  }): Promise<PasswordChangeResult> => {
    const { platform, cookies, request, url } = getRequestEvent();
    const session = cookies.get(COOKIES.SESSION_NAME);
    if (!session) return { ok: false, why: 'failed' };

    const host = request.headers.get('host');
    const origin =
      request.headers.get('origin') ?? (host ? `http://${host}` : undefined);
    let response: Response;
    try {
      response = await fetch(
        `${serverApiUrl(platform, 'auth')}${BETTERAUTH_CHANGE_PASSWORD_PATH}`,
        {
          method: 'POST',
          headers: {
            [HEADERS.CONTENT_TYPE]: MIME_TYPES.APPLICATION.JSON,
            Cookie: buildAuthForwardingCookie(session),
            ...(origin ? { Origin: origin } : {}),
            ...passwordChangedAt(url),
          },
          body: JSON.stringify({
            currentPassword: _currentPassword,
            newPassword: _newPassword,
            revokeOtherSessions: signOutOthers === true,
          }),
        }
      );
    } catch (error) {
      logger.warn('You: the password change did not reach the auth worker', {
        reason: error instanceof Error ? error.message : String(error),
      });
      return { ok: false, why: 'failed' };
    }

    const body = (await response.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!response.ok) {
      if (response.status === 429) return { ok: false, why: 'busy' };
      const code = typeof body?.code === 'string' ? body.code : undefined;
      if (code === 'INVALID_PASSWORD') return { ok: false, why: 'wrong' };
      if (code === 'PASSWORD_TOO_SHORT') return { ok: false, why: 'short' };
      logger.warn('You: the password was not changed', {
        status: response.status,
        code,
      });
      return { ok: false, why: 'failed' };
    }

    // Every other session ended: this browser keeps the new one, from the
    // signed cookie BetterAuth set (the body's token is the unsigned one).
    if (signOutOthers) {
      const token = extractSessionToken(response);
      if (token) {
        cookies.set(
          COOKIES.SESSION_NAME,
          token,
          getCookieConfig(platform?.env, host ?? undefined, {
            maxAge: COOKIES.SESSION_MAX_AGE,
          })
        );
      }
    }
    return { ok: true };
  }
);
