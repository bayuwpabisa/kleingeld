import { defineConfig } from "cypress";

export default defineConfig({
  e2e: {
    // The production build on its own port, next to `next dev` (3000) and
    // Lighthouse (3100). scripts/e2e.ts starts it on this port.
    baseUrl: "http://localhost:3200",
    // A test that fails now and then has a cause to find; a retry hides it.
    retries: 0,
    video: false,
    viewportWidth: 1440,
    viewportHeight: 900,
    setupNodeEvents(on) {
      // The headless window is smaller than the viewport, which cuts the
      // screenshots of failed tests.
      on("before:browser:launch", (browser, launchOptions) => {
        if (browser.family === "chromium" && browser.isHeadless) {
          launchOptions.args.push("--window-size=1600,1200");
        }
        return launchOptions;
      });
    },
  },
});
