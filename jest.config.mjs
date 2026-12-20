import nextJest from "next/jest.js";

// next/jest sets up the SWC transform, mocks CSS/images/next/font,
// loads next.config.ts and ignores .next/ and node_modules/.
const createJestConfig = nextJest({ dir: "./" });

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
};

export default createJestConfig(config);
