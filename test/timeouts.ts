/**
 * Time for a test whose first step loads the charts' code (Recharts, through
 * next/dynamic). Jest loads every node_modules module again for each test
 * file, so the first chart in a file pays for loading Recharts inside the
 * test: about 1 s alone, 2–3 s while the full suite runs, and more than the
 * default 5 s right after a build. Pass it as the test's timeout and as the
 * `waitFor` timeout of the chart arriving.
 */
export const CHART_LOAD_TIMEOUT = 20_000;
