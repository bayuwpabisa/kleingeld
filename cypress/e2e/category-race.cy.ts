import { signInAsDemo } from "../support/session";

// Jest's database (PGlite) has a single connection, so requests that really
// overlap can only be tested here.
//
// Overlap depends on timing. Without it these tests still pass, they just
// prove nothing. They were seen to fail without the guards in
// categories-repo.ts against Neon, where a query takes about 20 ms; the
// database in CI is much closer, so there they may miss a broken guard.

type Category = { id: string; name: string };

/** Chrome sends at most six requests to one host at the same time. */
const AT_ONCE = 5;

function atOnce(send: () => Promise<Response>): Promise<Response[]> {
  return Promise.all(Array.from({ length: AT_ONCE }, send));
}

/**
 * Opens the database connections first, so that no request is late. Without
 * "no-store" Chrome sends equal GETs one by one, to answer them from its
 * cache, and a single connection would do.
 */
async function warmUp(win: Window) {
  await atOnce(() => win.fetch("/api/categories", { cache: "no-store" }));
}

function addCategory(win: Window, name: string) {
  return win.fetch("/api/categories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, type: "expense", icon: "gift" }),
  });
}

function statuses(responses: Response[]) {
  return responses.map((response) => response.status).sort();
}

/**
 * Runs `race` in the page. With the page's own `fetch`, because `cy.request`
 * sends one request after the other.
 */
function inPage<T>(race: (win: Window) => Promise<T>) {
  signInAsDemo();
  cy.visit("/");
  return cy.window().then({ timeout: 30_000 }, race);
}

describe("categories changed at the same time", () => {
  it("adds a name once", () => {
    const name = `Uji e2e ${Date.now()}`;

    inPage(async (win) => {
      await warmUp(win);
      const added = await atOnce(() => addCategory(win, name));
      const list = await win.fetch("/api/categories");
      const categories: Category[] = await list.json();
      return {
        statuses: statuses(added),
        saved: categories.filter((category) => category.name === name).length,
      };
    }).should("deep.equal", { statuses: [201, 409, 409, 409, 409], saved: 1 });
  });

  it("deletes a category once", () => {
    inPage(async (win) => {
      const added = await addCategory(win, `Uji e2e ${Date.now()}`);
      const { id }: Category = await added.json();
      await warmUp(win);
      const deleted = await atOnce(() =>
        win.fetch(`/api/categories/${id}`, { method: "DELETE" }),
      );
      return statuses(deleted);
    }).should("deep.equal", [200, 404, 404, 404, 404]);
  });
});
