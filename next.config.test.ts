/**
 * @jest-environment node
 */
import nextConfig from "./next.config";
import { securityHeaders } from "./lib/security-headers";

describe("next.config", () => {
  it("sends the security headers on every path", async () => {
    // Jest runs with NODE_ENV "test", so this is the production policy.
    await expect(nextConfig.headers?.()).resolves.toStrictEqual([
      { source: "/(.*)", headers: securityHeaders(false) },
    ]);
  });

  it("does not tell which framework serves the app", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
