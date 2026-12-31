import type { Result } from "axe-core";

const LOADING = [
  '[aria-busy="true"]:visible',
  ".animate-pulse:visible",
  '[data-testid="chart-loading"]:visible',
].join(", ");

/** "button-name: #konten > button", so a failure names the rule and element. */
function describeViolation({ id, nodes }: Result): string {
  return `${id}: ${nodes.map((node) => node.target.join(" ")).join(", ")}`;
}

function checkLoadedPage() {
  // axe on a skeleton would pass without having seen the page.
  cy.get(LOADING).should("not.exist");
  cy.checkA11y(undefined, undefined, (violations) => {
    expect(violations.map(describeViolation), "axe violations").to.deep.equal(
      [],
    );
  });
}

/**
 * Runs axe on the current page, on a desktop (1440) and on a phone (390).
 * Call `cy.injectAxe()` once after each `cy.visit()` first.
 *
 * `phoneContent`: what only the phone layout shows, for a page that loads other
 * data there. Its skeleton appears a moment after the resize, so waiting for
 * "nothing is loading" alone can be too early.
 */
export function checkAccessibility({
  phoneContent,
}: { phoneContent?: string } = {}) {
  checkLoadedPage();
  cy.viewport(390, 844);
  if (phoneContent) cy.get(phoneContent).should("be.visible");
  checkLoadedPage();
  cy.viewport(1440, 900);
}
