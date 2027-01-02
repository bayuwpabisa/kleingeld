// Loaded before every spec.
import "cypress-axe";

import { THEME_STORAGE_KEY } from "../../lib/theme";

/**
 * Cypress puts "<head> <script>…" into every page. React counts the space as a
 * node it did not render and throws a hydration error (#418) that no visitor
 * gets. Only that space goes: hydration errors of the app still fail the test.
 */
function removeInjectedSpace(doc: Document) {
  // Cypress fires `window:before:load` from the script it injected.
  const space = doc.currentScript?.previousSibling;
  if (space?.nodeType === Node.TEXT_NODE && space.textContent?.trim() === "") {
    space.remove();
  }
}

// Any console.error fails the test, as in jest.setup.ts: React's warnings and
// errors a component swallows only show up there.
let loggedErrors: string[] = [];

function recordConsoleErrors(win: Cypress.AUTWindow) {
  const consoleError = win.console.error;
  win.console.error = (...args: unknown[]) => {
    loggedErrors.push(args.map(String).join(" "));
    consoleError.apply(win.console, args);
  };
}

beforeEach(() => {
  loggedErrors = [];
  cy.on("window:before:load", (win) => {
    removeInjectedSpace(win.document);
    recordConsoleErrors(win);
    // Always the light theme, whatever this computer prefers.
    win.localStorage.setItem(THEME_STORAGE_KEY, "light");
  });
});

afterEach(() => {
  expect(loggedErrors, "console.error calls").to.deep.equal([]);
});
