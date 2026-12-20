/** Pure helpers for scripts/lighthouse.ts, kept apart so Jest can test them. */

const SESSION_COOKIE = /^(?:__Secure-)?better-auth\.session_token=/;

/**
 * The Better Auth session cookie from a response's Set-Cookie headers, as
 * "name=value" ready for a Cookie header, or null when the sign-in set none.
 */
export function sessionCookieFrom(setCookie: string[]): string | null {
  const header = setCookie.find((value) => SESSION_COOKIE.test(value));
  if (header === undefined) return null;
  return header.split(";", 1)[0] ?? null;
}

export type AuditedUrl = { requestedUrl: string; finalUrl: string };

/**
 * Requested URLs whose page ended on another path. Without a valid session
 * the proxy sends app pages to /login, and Lighthouse would score the login
 * page instead; the query string is ignored.
 */
export function wrongFinalUrls(results: AuditedUrl[]): string[] {
  return results
    .filter(
      ({ requestedUrl, finalUrl }) =>
        new URL(requestedUrl).pathname !== new URL(finalUrl).pathname,
    )
    .map(({ requestedUrl }) => requestedUrl);
}
