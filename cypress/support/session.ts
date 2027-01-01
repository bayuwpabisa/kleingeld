/**
 * Signs in as the demo user without the UI; `cy.visit()` a page afterwards.
 *
 * Every spec of a run shares this one sign-in, because the production build
 * allows 5 demo sign-ins per minute. The sign-in resets the demo data, so a
 * spec can find changes an earlier spec made: compare numbers from before and
 * after a step, never with fixed ones. A test that signs out needs a sign-in
 * of its own, since signing out ends this session on the server too.
 */
export function signInAsDemo() {
  cy.session(
    "demo",
    () => {
      cy.request({
        method: "POST",
        url: "/api/auth/sign-in/demo",
        // Better Auth answers 403 to a request with cookies but no Origin.
        headers: { Origin: Cypress.config("baseUrl") },
        body: {},
      });
    },
    {
      cacheAcrossSpecs: true,
      validate() {
        cy.request("/api/auth/get-session")
          .its("body.user.email")
          .should("eq", "demo@kleingeld.app");
      },
    },
  );
}
