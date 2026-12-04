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
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  sessionCookieFrom,
  wrongFinalUrls,
  type AuditedUrl,
} from "./lighthouse-checks";

const PORT = 3100; // the same port as lighthouserc.cjs
const BASE_URL = `http://localhost:${PORT}`;
const READY_TIMEOUT_MS = 120_000;
const LHCI_DIR = path.join(process.cwd(), ".lighthouseci");
const LHCI_CLI = path.join("node_modules", "@lhci", "cli", "src", "cli.js");
const NEXT_CLI = path.join("node_modules", "next", "dist", "bin", "next");

const appPages = process.argv.includes("--app");

async function request(
  url: string,
  init?: RequestInit,
): Promise<Response | null> {
  try {
    return await fetch(url, init);
  } catch {
    return null;
  }
}

function startServer(): ChildProcess {
  return spawn(process.execPath, [NEXT_CLI, "start", "-p", String(PORT)], {
    // Better Auth's base URL must be this server: in a browser that already
    // has cookies, sign-ins from another origin get 403 INVALID_ORIGIN.
    env: { ...process.env, BETTER_AUTH_URL: BASE_URL },
    stdio: ["ignore", "inherit", "inherit"],
  });
}

async function waitUntilReady(server: ChildProcess): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`next start exited with code ${server.exitCode}`);
    }
    const response = await request(`${BASE_URL}/`);
    if (response?.ok) return;
    await delay(500);
  }
  throw new Error(`next start did not answer within ${READY_TIMEOUT_MS} ms`);
}

function stopServer(server: ChildProcess): void {
  if (server.pid === undefined || server.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"]);
  } else {
    server.kill("SIGTERM");
  }
}

async function demoSessionCookie(): Promise<string> {
  const response = await request(`${BASE_URL}/api/auth/sign-in/demo`, {
    method: "POST",
    headers: { Origin: BASE_URL, "Content-Type": "application/json" },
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
  const check = await request(`${BASE_URL}/api/auth/get-session`, {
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

async function main(): Promise<number> {
  if ((await request(`${BASE_URL}/`)) !== null) {
    console.error(
      `Port ${PORT} is already in use. Stop that server first, so the audit measures this build.`,
    );
    return 1;
  }

  const server = startServer();
  try {
    await waitUntilReady(server);
    const cookie = appPages ? await demoSessionCookie() : null;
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
  } finally {
    stopServer(server);
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
