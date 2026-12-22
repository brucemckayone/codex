/**
 * Where the org footer ("Powered by…", About, Terms, Privacy) is drawn
 * (Codex-4mxee.10.9): for visitors only. Inside the org it is hidden, as
 * prototype H draws the app (owner, 2026-12-16: "Hide it inside, as H"); the
 * studio has its own chrome and never had it.
 */
export function showsOrgFooter({
  studio,
  inside,
}: {
  studio: boolean;
  inside: boolean;
}): boolean {
  return !studio && !inside;
}
