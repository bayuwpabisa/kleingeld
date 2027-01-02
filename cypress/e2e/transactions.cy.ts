import { signInAsDemo } from "../support/session";

// Every amount in the demo data is a multiple of 500, so this one stands out.
const AMOUNT = 12_345;
const AMOUNT_TEXT = "12.345";

type Summary = { balance: number; expense: number };

/** "Saldo −Rp2.574.000" → -2574000. */
function readAmount(text: string, label: string): number {
  const [, sign, digits] =
    new RegExp(`${label}\\s+(−?)Rp([\\d.]+)`).exec(text) ?? [];
  if (!digits) throw new Error(`No amount for ${label} in "${text}"`);
  const amount = Number(digits.replaceAll(".", ""));
  return sign ? -amount : amount;
}

function readSummary(text: string): Summary {
  return {
    balance: readAmount(text, "Saldo"),
    expense: readAmount(text, "Pengeluaran"),
  };
}

/** The text of "Ringkasan bulan ini" on the dashboard, as a visitor sees it. */
function summaryText() {
  return cy
    .contains("section:visible", "Ringkasan bulan ini")
    .invoke("prop", "innerText");
}

/** Retries until the numbers have loaded again. `step` names a failure. */
function expectSummary(step: string, expected: Summary) {
  summaryText().should((text: string) => {
    expect(readSummary(text), step).to.deep.equal(expected);
  });
}

function recentTransactions() {
  return cy.contains("section:visible", "Transaksi terbaru");
}

/** A field of the open dialog, by its label. */
function dialogField(label: string) {
  return cy
    .contains("dialog[open] label", label)
    .invoke("attr", "for")
    .then((id) => cy.get(`[id="${id}"]`));
}

/** By the link, without a page load: a load would bring new numbers anyway. */
function openPage(link: string, path: string) {
  cy.contains('nav[aria-label="Navigasi utama"]:visible a', link).click();
  cy.location("pathname").should("eq", path);
}

describe("transactions", () => {
  it("adds, deletes and restores one, with the dashboard up to date", () => {
    const note = `Uji e2e ${Date.now()}`;

    signInAsDemo();
    cy.visit("/dashboard");
    // The charts are drawn in the browser only, so the page is interactive.
    cy.get(".recharts-bar-rectangle:visible").should("exist");

    summaryText()
      .should((text: string) => {
        readSummary(text);
      })
      .then((text: string) => {
        const before = readSummary(text);
        // Each step expects other numbers than the one before it, so old
        // numbers from the cache cannot pass.
        const withTransaction = {
          balance: before.balance - AMOUNT,
          expense: before.expense + AMOUNT,
        };

        cy.contains("button:visible", "Tambah transaksi").click();
        dialogField("Nominal")
          .type(String(AMOUNT))
          .should("have.value", AMOUNT_TEXT);
        dialogField("Kategori").select("Makan");
        dialogField("Catatan").type(note);
        cy.contains("dialog[open] button", /^Simpan$/).click();

        cy.get("dialog[open]").should("not.exist");
        expectSummary("after adding", withTransaction);
        recentTransactions()
          .contains("li", note)
          .should("contain.text", AMOUNT_TEXT);

        openPage("Transaksi", "/transactions");
        cy.get(`button[aria-label="Hapus ${note}"]:visible`).click();
        cy.contains("dialog[open]", "Hapus transaksi ini?")
          .contains("button", /^Hapus$/)
          .click();
        cy.contains("[data-toast]", "Transaksi dihapus");
        cy.get("table:visible").should("not.contain.text", note);

        openPage("Dashboard", "/dashboard");
        expectSummary("after deleting", before);
        recentTransactions()
          .should("not.contain.text", note)
          .find("li")
          .should("have.length", 5);

        cy.contains("[data-toast] button", "Urungkan").click();
        expectSummary("after restoring", withTransaction);
        recentTransactions()
          .contains("li", note)
          .should("contain.text", AMOUNT_TEXT);
      });
  });
});
