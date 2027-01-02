/**
 * Runs Lighthouse CI (lighthouserc.cjs) against the production build.
 *
 *   npm run build && npm run lighthouse        # / and /login (also in CI)
 *   npm run build && npm run lighthouse:app    # the signed-in pages
 *
 * Starts `next start` on port 3100 itself, because the app pages need a demo
 * session cookie and the cookie only exists once the server answers. The demo
 * sign-in resets the demo account's data, like the "Coba akun demo" button.
 * Fails when a page ended somewhere else (e.g. /login), so a missing session
 * can never pass as a good score. Set CHROME_PATH when Chrome is not installed.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  sessionCookieFrom,
  wrongFinalUrls,
  type AuditedUrl,
} from "./lighthouse-checks";
import { request, withNextServer } from "./next-server";

const PORT = 3100; // the same port as lighthouserc.cjs
const LHCI_DIR = path.join(process.cwd(), ".lighthouseci");
const LHCI_CLI = path.join("node_modules", "@lhci", "cli", "src", "cli.js");

const appPages = process.argv.includes("--app");

async function demoSessionCookie(baseUrl: string): Promise<string> {
  const response = await request(`${baseUrl}/api/auth/sign-in/demo`, {
    method: "POST",
    headers: { Origin: baseUrl, "Content-Type": "application/json" },
    body: "{}",
  });
  if (response === null) throw new Error("Demo sign-in: no answer");
  if (!response.ok) {
    throw new Error(
      `Demo sign-in failed: ${response.status} ${await response.text()}`,
    );
  }
  const cookie = sessionCookieFrom(response.headers.getSetCookie());
  if (cookie === null) throw new Error("Demo sign-in set no session cookie");

  // A page request cannot prove the cookie works: the proxy only checks that
  // a cookie exists, and the prerendered shell answers 200 before the stream
  // redirects to /login. Better Auth's own session endpoint can.
  const check = await request(`${baseUrl}/api/auth/get-session`, {
    headers: { Cookie: cookie },
  });
  const session: unknown = check?.ok ? await check.json() : null;
  if (typeof session !== "object" || session === null || !("user" in session)) {
    throw new Error("The demo session cookie does not give a session");
  }
  return cookie;
}

function runLighthouse(cookie: string | null): number {
  const result = spawnSync(
    process.execPath,
    [LHCI_CLI, "autorun", "--config=./lighthouserc.cjs"],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        LHCI_PAGES: appPages ? "app" : "public",
        ...(cookie === null ? {} : { LHCI_COOKIE: cookie }),
      },
    },
  );
  return result.status ?? 1;
}

function auditedUrlOf(report: unknown): AuditedUrl {
  if (
    typeof report === "object" &&
    report !== null &&
    "requestedUrl" in report &&
    "finalDisplayedUrl" in report &&
    typeof report.requestedUrl === "string" &&
    typeof report.finalDisplayedUrl === "string"
  ) {
    return {
      requestedUrl: report.requestedUrl,
      finalUrl: report.finalDisplayedUrl,
    };
  }
  throw new Error("A Lighthouse report has no requested or final URL");
}

/** Every run's report, as LHCI collect saved them (lhr-*.json). */
function auditedUrls(): AuditedUrl[] {
  return readdirSync(LHCI_DIR)
    .filter((file) => /^lhr-.*\.json$/.test(file))
    .map((file) => {
      const report: unknown = JSON.parse(
        readFileSync(path.join(LHCI_DIR, file), "utf8"),
      );
      return auditedUrlOf(report);
    });
}

async function audit(baseUrl: string): Promise<number> {
  const cookie = appPages ? await demoSessionCookie(baseUrl) : null;
  const status = runLighthouse(cookie);

  const audited = auditedUrls();
  const wrong = wrongFinalUrls(audited);
  if (audited.length === 0) {
    console.error("Lighthouse saved no reports.");
    return 1;
  }
  if (wrong.length > 0) {
    console.error(
      `These pages ended on another URL, so their scores are not theirs:\n${[...new Set(wrong)].join("\n")}`,
    );
    return 1;
  }
  return status;
}

withNextServer(PORT, audit).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
