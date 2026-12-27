import nextJest from "next/jest.js";

// next/jest sets up the SWC transform, mocks CSS/images/next/font,
// loads next.config.ts and ignores .next/ and node_modules/.
const createJestConfig = nextJest({ dir: "./" });

/** Coverage limits of a file with core rules: everything but some branches. */
const coreFile = (/** @type {number} */ branches) => ({
  statements: 100,
  branches,
  functions: 100,
  lines: 100,
});

/** @type {import('jest').Config} */
const config = {
  testEnvironment: "jsdom",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
  },
  testPathIgnorePatterns: ["<rootDir>/.next/", "<rootDir>/node_modules/"],
  // Locally half the cores, not all but one: on a 12-core laptop with a
  // browser and an editor open, 11 workers took 5-6 GB and every core, and a
  // second heavy job (a build, another full run) used up the memory; tests
  // close to their timeout then failed (plan 2026-11-21, A2-F4). CI
  // (GitHub sets CI) keeps Jest's default.
  ...(process.env.CI ? {} : { maxWorkers: "50%" }),
  // Coverage runs only with `npm run test:coverage` (CI uses it too). It counts
  // all app code, also files no test loads.
  collectCoverageFrom: [
    "{app,components,features,lib,schemas,db}/**/*.{ts,tsx}",
    "proxy.ts",
    "!**/*.test.{ts,tsx}",
    // Not app code: the development-only component page, the in-memory test
    // database, and the scripts that seed the demo account and load .env.local.
    "!app/dev/**",
    "!db/testing/**",
    "!db/{seed,load-env}.ts",
  ],
  // Printed only: an HTML report in coverage/ would be linted by ESLint.
  coverageReporters: [["text", { skipFull: true }], "text-summary"],
  // The measured percentages, rounded down (plan 2026-11-23, U6). The money,
  // date, budget and bill rules have their own limits, so losing one branch
  // there fails even when the rest hides it; Jest leaves these files out of
  // `global`. The branches they miss are fallbacks that only satisfy the types
  // (`[year = 0]`, `?? ""`).
  coverageThreshold: {
    global: { statements: 92, branches: 94, functions: 95, lines: 92 },
    "lib/money.ts": coreFile(100),
    "lib/date.ts": coreFile(69),
    "features/budgets/budget-status.ts": coreFile(100),
    "features/bills/bill-schedule.ts": coreFile(92),
    "features/bills/bill-overview.ts": coreFile(94),
    "features/transactions/periods.ts": coreFile(78),
  },
};

export default createJestConfig(config);
