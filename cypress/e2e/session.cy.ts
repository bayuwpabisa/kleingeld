import { signInAsDemo } from "../support/session";

const DEMO_EMAIL = "demo@kleingeld.app";
/** The login page that leads back to /transactions?type=expense. */
const LOGIN_FOR_EXPENSES = "?next=%2Ftransactions%3Ftype%3Dexpense";

function expectLogin(search: string) {
  cy.location("pathname").should("eq", "/login");
  cy.location("search").should("eq", search);
  cy.contains("button:visible", "Masuk dengan akun demo");
}

/** The rows are loaded in the browser, so the page is interactive too. */
function waitForTransactions() {
  cy.get("table:visible tbody tr").should("have.length.greaterThan", 1);
}

describe("session", () => {
  // Signs in by itself: signing out would end the shared session.
  it("returns to the page asked for, and signs out for good", () => {
    cy.visit("/transactions?type=expense");
    expectLogin(LOGIN_FOR_EXPENSES);

    cy.contains("button:visible", "Masuk dengan akun demo").click();
    // The server resets the demo data before it signs in.
    cy.location("pathname", { timeout: 30_000 }).should("eq", "/transactions");
    cy.location("search").should("eq", "?type=expense");
    cy.get('input[name="transaction-type"][value="expense"]:visible').should(
      "be.checked",
    );
    waitForTransactions();
    cy.get("body").should("contain.text", DEMO_EMAIL);

    cy.contains("button:visible", "Keluar").click();
    cy.location("pathname").should("eq", "/");
    cy.contains("button:visible", "Coba akun demo");
    // The whole body, not only what is visible: Next can keep the pages it
    // leaves in the DOM, hidden, and the user's details with them.
    cy.get("body").should("not.contain.text", DEMO_EMAIL);

    cy.visit("/dashboard");
    expectLogin("?next=%2Fdashboard");
  });

  it("skips the login page when already signed in", () => {
    signInAsDemo();
    cy.visit("/login");
    cy.location("pathname").should("eq", "/dashboard");
    cy.contains("h1:visible", "Dashboard");
  });

  it("asks to sign in again when the session is lost", () => {
    signInAsDemo();
    cy.visit("/transactions");
    waitForTransactions();

    cy.clearCookies();
    cy.contains(
      'label:has(input[name="transaction-type"]):visible',
      "Pengeluaran",
    ).click();
    // The API answers 401, and the app opens the login page.
    expectLogin(LOGIN_FOR_EXPENSES);
  });
});
