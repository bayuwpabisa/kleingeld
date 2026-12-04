/**
 * @jest-environment node
 */
import { sessionCookieFrom, wrongFinalUrls } from "./lighthouse-checks";

describe("sessionCookieFrom", () => {
  it("picks the session token and drops its attributes", () => {
    expect(
      sessionCookieFrom([
        "better-auth.session_data=x; Path=/",
        "better-auth.session_token=abc.def; Path=/; HttpOnly; SameSite=Lax",
      ]),
    ).toBe("better-auth.session_token=abc.def");
  });

  it("accepts the __Secure- prefix used over https", () => {
    expect(
      sessionCookieFrom([
        "__Secure-better-auth.session_token=abc.def; Path=/; Secure",
      ]),
    ).toBe("__Secure-better-auth.session_token=abc.def");
  });

  it("returns null without a session token", () => {
    expect(sessionCookieFrom(["better-auth.session_data=x; Path=/"])).toBe(
      null,
    );
    expect(sessionCookieFrom([])).toBe(null);
  });
});

describe("wrongFinalUrls", () => {
  it("accepts pages that ended where they were asked", () => {
    expect(
      wrongFinalUrls([
        {
          requestedUrl: "http://localhost:3100/dashboard",
          finalUrl: "http://localhost:3100/dashboard",
        },
        {
          requestedUrl: "http://localhost:3100/transactions",
          finalUrl: "http://localhost:3100/transactions?page=1",
        },
      ]),
    ).toStrictEqual([]);
  });

  it("reports a page that was sent to the login page", () => {
    expect(
      wrongFinalUrls([
        {
          requestedUrl: "http://localhost:3100/dashboard",
          finalUrl: "http://localhost:3100/login?next=%2Fdashboard",
        },
        {
          requestedUrl: "http://localhost:3100/bills",
          finalUrl: "http://localhost:3100/bills",
        },
      ]),
    ).toStrictEqual(["http://localhost:3100/dashboard"]);
  });
});
