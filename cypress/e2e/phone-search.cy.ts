import { signInAsDemo } from "../support/session";

const LIST = '[data-testid="transaction-list"]:visible';
const ROW = `${LIST} a[data-focus-id]`;

/** By id: several rows can have the same title. */
function rowOf(id: string) {
  return `${ROW}[data-focus-id="${id}"]`;
}

/** Searches the list for "kopi" and opens the first row. Yields its id. */
function openFromSearch() {
  cy.visit("/transactions");
  // The rows are loaded in the browser, so the page is interactive too.
  cy.get(ROW).should("have.length.greaterThan", 1);
  cy.get('input[type="search"]:visible').type("kopi");
  cy.location("search").should("eq", "?q=kopi");
  // The old rows stay on screen until the new ones arrive. This text, for
  // screen readers, is only there afterwards.
  cy.contains(`${LIST} p`, /^\d+ transaksi ditemukan$/);

  return cy
    .get(ROW)
    .first()
    .invoke("attr", "data-focus-id")
    .then((id) => {
      cy.get(rowOf(String(id))).click();
      cy.location("pathname").should("eq", `/transactions/${id}/edit`);
      cy.location("search").should("eq", "?q=kopi");
      cy.contains("button:visible", "Simpan perubahan");
      return cy.wrap(String(id));
    });
}

function expectSearchKept() {
  cy.location("pathname").should("eq", "/transactions");
  cy.location("search").should("eq", "?q=kopi");
  cy.get('input[type="search"]:visible').should("have.value", "kopi");
}

describe("search on a phone", () => {
  beforeEach(() => {
    cy.viewport(390, 844);
    signInAsDemo();
  });

  it("is kept when going back from a transaction", () => {
    openFromSearch().then((id) => {
      // In main: the bottom navigation has a link "Transaksi" too.
      cy.contains("main a:visible", "Transaksi").click();
      expectSearchKept();
      cy.get(rowOf(id)).should("exist");
    });
  });

  it("is kept after saving a transaction", () => {
    const note = `Uji e2e ${Date.now()}`;

    openFromSearch().then((id) => {
      cy.contains("label:visible", "Catatan")
        .invoke("attr", "for")
        .then((field) => {
          cy.get(`[id="${field}"]`).clear();
          cy.get(`[id="${field}"]`).type(note);
        });
      cy.contains("button:visible", "Simpan perubahan").click();
      expectSearchKept();
      // Still found without "kopi" in the note: its category has the word.
      cy.get(rowOf(id)).should("contain.text", note);
    });
  });

  it("is kept after deleting a transaction", () => {
    openFromSearch().then((id) => {
      cy.contains("button:visible", "Hapus transaksi").click();
      cy.contains("dialog[open]", "Hapus transaksi ini?")
        .contains("button", /^Hapus$/)
        .click();
      expectSearchKept();
      cy.contains("[data-toast]", "Transaksi dihapus");
      cy.get(ROW).should("have.length.greaterThan", 0);
      cy.get(rowOf(id)).should("not.exist");
    });
  });
});
