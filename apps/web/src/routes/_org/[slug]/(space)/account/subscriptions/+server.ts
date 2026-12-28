/** What they pay for in this space: `$lib/server/account-door`. */
import { accountDoor } from '$lib/server/account-door';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = accountDoor('/membership');
