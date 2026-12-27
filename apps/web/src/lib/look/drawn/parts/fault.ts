/**
 * What went wrong, as somebody would say it, from the status a page failed
 * with. Pure.
 *
 *   gone     nothing at this address, or an address that is missing a part
 *   signin   it needs somebody signed in, and nobody is
 *   shut     somebody is, and it is not for them
 *   line     no connection
 *   unread   the server is there and could not answer now
 *   broke    anything else
 */
export type Fault = 'gone' | 'signin' | 'shut' | 'line' | 'unread' | 'broke';

export function faultOf({
  status,
  signedIn,
  connected,
}: {
  status: number;
  signedIn: boolean;
  /** The browser has a connection. True where nobody can tell (the server). */
  connected: boolean;
}): Fault {
  // An answer that came is the answer, connected or not by now.
  if ([400, 404, 410].includes(status)) return 'gone';
  if (status === 401) return 'signin';
  if (status === 403) return signedIn ? 'shut' : 'signin';
  if (!connected) return 'line';
  if ([408, 429, 502, 503, 504].includes(status)) return 'unread';
  return 'broke';
}
