/**
 * The production server (`next start` on the existing build) for scripts that
 * need one running only while they work.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const READY_TIMEOUT_MS = 120_000;
const NEXT_CLI = path.join("node_modules", "next", "dist", "bin", "next");

/** `fetch`, with null instead of an error when nothing answers. */
export async function request(
  url: string,
  init?: RequestInit,
): Promise<Response | null> {
  try {
    return await fetch(url, init);
  } catch {
    return null;
  }
}

function startServer(port: number, baseUrl: string): ChildProcess {
  return spawn(process.execPath, [NEXT_CLI, "start", "-p", String(port)], {
    // Better Auth's base URL must be this server: in a browser that already
    // has cookies, sign-ins from another origin get 403 INVALID_ORIGIN.
    env: { ...process.env, BETTER_AUTH_URL: baseUrl },
    stdio: ["ignore", "inherit", "inherit"],
  });
}

async function waitUntilReady(
  server: ChildProcess,
  baseUrl: string,
): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`next start exited with code ${server.exitCode}`);
    }
    const response = await request(`${baseUrl}/`);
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

/**
 * Starts the server on `port`, calls `run` with its address once it answers,
 * and stops it when `run` is done or fails. Refuses a port that already
 * answers, so a run never measures or tests an old build.
 */
export async function withNextServer<Result>(
  port: number,
  run: (baseUrl: string) => Promise<Result>,
): Promise<Result> {
  const baseUrl = `http://localhost:${port}`;
  if ((await request(`${baseUrl}/`)) !== null) {
    throw new Error(
      `Port ${port} is already in use. Stop that server first, so this run uses the current build.`,
    );
  }

  const server = startServer(port, baseUrl);
  try {
    await waitUntilReady(server, baseUrl);
    // Without this await, `finally` would stop the server during the run.
    return await run(baseUrl);
  } finally {
    stopServer(server);
  }
}
