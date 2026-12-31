/**
 * Runs the Cypress tests (cypress/e2e) against the production build.
 *
 *   npm run build && npm run e2e
 *   npm run e2e -- --spec cypress/e2e/demo.cy.ts    # extra Cypress arguments
 *
 * Starts `next start` on port 3200 itself and stops it afterwards. The tests
 * sign in as the demo user, which resets the demo account's data. Exits with
 * Cypress's own code: the number of failed tests.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { withNextServer } from "./next-server";

const PORT = 3200; // the same port as baseUrl in cypress.config.ts
const CYPRESS_CLI = path.join("node_modules", "cypress", "bin", "cypress");

async function runCypress(): Promise<number> {
  const result = spawnSync(
    process.execPath,
    [CYPRESS_CLI, "run", "--browser", "chrome", ...process.argv.slice(2)],
    { stdio: "inherit" },
  );
  return result.status ?? 1;
}

withNextServer(PORT, runCypress).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
