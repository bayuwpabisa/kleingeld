/**
 * Response headers for every path, set by `headers()` in next.config.ts.
 * Pure (no Next imports), so the config and its tests can use it.
 *
 * The Content Security Policy is static, so pages stay static and partially
 * prerendered: a nonce would need every page rendered per request (measured
 * in docs/plans/2026-11-21-a11y-security-audit.md, A3). Next and React put
 * inline scripts in the HTML (flight data, Suspense reveal, the theme
 * script), hence `'unsafe-inline'` for scripts; inline `style` attributes
 * (meters, charts) need it for styles. A resource from another origin, or
 * `eval`/`new Function`, must be allowed here, or the browser blocks it.
 * HSTS comes from Vercel; `upgrade-insecure-requests` is left out, as it
 * would add nothing (one origin, relative URLs, HTTPS forced by HSTS).
 */

/** The policy; `isDev` adds `'unsafe-eval'`, which React uses for debugging. */
export function contentSecurityPolicy(isDev: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export type Header = { key: string; value: string };

export function securityHeaders(isDev: boolean): Header[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(isDev) },
    // The browser does not guess a file's type.
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Paths and queries (transaction filters) stay on this site.
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // Features the app does not use. No `browsing-topics`: Chrome no longer
    // knows it and logs "Unrecognized feature" on every page.
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=()",
    },
    // Clickjacking, for browsers without `frame-ancestors`.
    { key: "X-Frame-Options", value: "DENY" },
    // No other window keeps a handle on the app (sign-in redirects, no popup).
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
}
