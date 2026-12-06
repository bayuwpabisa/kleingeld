/**
 * @jest-environment node
 */
import { contentSecurityPolicy, securityHeaders } from "./security-headers";

/** "a b; c d" → { a: ["b"], c: ["d"] } */
function directives(policy: string) {
  return Object.fromEntries(
    policy
      .split(";")
      .map((part) => part.trim().split(/\s+/))
      .filter(([name]) => name)
      .map(([name, ...sources]) => [name, sources]),
  );
}

describe("contentSecurityPolicy", () => {
  it("allows only the app's own origin, with inline scripts and styles", () => {
    expect(directives(contentSecurityPolicy(false))).toStrictEqual({
      "default-src": ["'self'"],
      "script-src": ["'self'", "'unsafe-inline'"],
      "style-src": ["'self'", "'unsafe-inline'"],
      "img-src": ["'self'", "blob:", "data:"],
      "font-src": ["'self'"],
      "connect-src": ["'self'"],
      "object-src": ["'none'"],
      "base-uri": ["'self'"],
      "form-action": ["'self'"],
      "frame-ancestors": ["'none'"],
    });
  });

  it("allows eval only in development, where React uses it for debugging", () => {
    expect(
      directives(contentSecurityPolicy(false))["script-src"],
    ).not.toContain("'unsafe-eval'");
    expect(directives(contentSecurityPolicy(true))["script-src"]).toStrictEqual(
      ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
    );
  });
});

describe("securityHeaders", () => {
  it("sends the policy and the other headers", () => {
    expect(securityHeaders(false)).toStrictEqual([
      { key: "Content-Security-Policy", value: contentSecurityPolicy(false) },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
      },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ]);
  });

  it("uses the development policy in development", () => {
    expect(securityHeaders(true)[0]).toStrictEqual({
      key: "Content-Security-Policy",
      value: contentSecurityPolicy(true),
    });
  });
});
