/**
 * Lighthouse CI: budgets for the production build, mobile emulation.
 *
 * Run it through scripts/lighthouse.ts (npm run lighthouse / lighthouse:app),
 * which starts `next start` on PORT, signs in as the demo user for the app
 * pages and checks that no page was redirected to /login. This file only
 * says what to audit and what must hold.
 *
 * Budgets are Google's "good" Core Web Vitals thresholds. INP is a field
 * metric, so the lab gate is Total Blocking Time at the same budget; the
 * lab INP audit only warns because not every Lighthouse run reports it.
 */

/** Port scripts/lighthouse.ts starts the production server on. */
const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;

/** Static pages, no session needed: these run in CI on every PR. */
const PUBLIC_PATHS = ["/", "/login"];
/** Signed-in pages: need the demo session cookie and a database. */
const APP_PATHS = ["/dashboard", "/transactions", "/budgets", "/bills"];

const LCP_BUDGET_MS = 2500; // "good" Largest Contentful Paint
const TBT_BUDGET_MS = 200; // lab stand-in for "good" INP (200 ms)
const INP_BUDGET_MS = 200; // "good" Interaction to Next Paint
const CLS_BUDGET = 0.1; // "good" Cumulative Layout Shift

const PERFORMANCE_MIN = 0.9; // the v1 target: Lighthouse mobile >= 90
const ACCESSIBILITY_MIN = 0.95;
const BEST_PRACTICES_MIN = 0.9;
const SEO_MIN = 0.95;

/** Odd, so the median run is a real run. */
const RUNS = 3;

const paths = process.env.LHCI_PAGES === "app" ? APP_PATHS : PUBLIC_PATHS;
const cookie = process.env.LHCI_COOKIE;

module.exports = {
  ci: {
    collect: {
      url: paths.map((path) => `${BASE_URL}${path}`),
      numberOfRuns: RUNS,
      settings: {
        onlyCategories: [
          "performance",
          "accessibility",
          "best-practices",
          "seo",
        ],
        ...(cookie ? { extraHeaders: { Cookie: cookie } } : {}),
        // GitHub's runners need it; locally Chrome keeps its sandbox.
        ...(process.env.CI ? { chromeFlags: "--no-sandbox" } : {}),
      },
    },
    assert: {
      aggregationMethod: "median-run",
      assertions: {
        "largest-contentful-paint": [
          "error",
          { maxNumericValue: LCP_BUDGET_MS },
        ],
        "total-blocking-time": ["error", { maxNumericValue: TBT_BUDGET_MS }],
        "cumulative-layout-shift": ["error", { maxNumericValue: CLS_BUDGET }],
        "interaction-to-next-paint": [
          "warn",
          { maxNumericValue: INP_BUDGET_MS },
        ],
        // A script or resource the CSP blocks (lib/security-headers.ts)
        // logs an error; so does any other script error on load.
        "errors-in-console": ["error", { maxLength: 0 }],
        "categories:performance": ["error", { minScore: PERFORMANCE_MIN }],
        "categories:accessibility": ["error", { minScore: ACCESSIBILITY_MIN }],
        "categories:best-practices": [
          "error",
          { minScore: BEST_PRACTICES_MIN },
        ],
        "categories:seo": ["error", { minScore: SEO_MIN }],
      },
    },
    upload: {
      target: "filesystem",
      outputDir: "./.lighthouseci/reports",
    },
  },
};
