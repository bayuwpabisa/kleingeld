import { checkAccessibility } from "../support/accessibility";

/** The other app pages, in the order of the sidebar. */
const PAGES = [
  {
    link: "Transaksi",
    path: "/transactions",
    title: "Transaksi",
    // The phone list; the desktop table has buttons instead of links.
    phoneContent: 'main a[href*="/edit"]:visible',
  },
  { link: "Budget", path: "/budgets", title: "Budget" },
  { link: "Tagihan", path: "/bills", title: "Tagihan & cicilan" },
  { link: "Pengaturan", path: "/settings", title: "Pengaturan" },
];

describe("demo account", () => {
  it("has accessible public pages", () => {
    cy.visit("/");
    cy.injectAxe();
    cy.contains("button:visible", "Coba akun demo");
    checkAccessibility();

    // Before the sign-in: afterwards /login redirects to the dashboard.
    cy.visit("/login");
    cy.injectAxe();
    cy.contains("button:visible", "akun demo");
    checkAccessibility();
  });

  it("opens every page from the landing page, all accessible", () => {
    cy.visit("/");
    cy.injectAxe();
    cy.contains("button:visible", "Coba akun demo").click();

    // The server resets the demo data before it signs in.
    cy.location("pathname", { timeout: 30_000 }).should("eq", "/dashboard");
    cy.contains("h1:visible", "Dashboard");
    // The demo's salary comes on the 25th, so until then the balance is often
    // below zero ("−Rp…").
    cy.contains("section:visible", "Ringkasan bulan ini")
      .invoke("prop", "innerText")
      .should("match", /Saldo\s+−?Rp\s*\d/)
      .and("match", /Pemasukan\s+Rp\s*\d/)
      .and("match", /Pengeluaran\s+Rp\s*\d/);
    for (const chart of [
      "Grafik tren bulanan",
      "Grafik pengeluaran per kategori",
    ]) {
      cy.contains("svg:visible", chart)
        .find(".recharts-bar-rectangle")
        .should("have.length.greaterThan", 1);
    }
    checkAccessibility();

    // By the links, without a page load, as a visitor would.
    for (const { link, path, title, phoneContent } of PAGES) {
      cy.contains('nav[aria-label="Navigasi utama"]:visible a', link).click();
      cy.location("pathname").should("eq", path);
      cy.contains("h1:visible", title);
      checkAccessibility({ phoneContent });
    }

    cy.contains("section:visible", "Profil").within(() => {
      cy.contains("Akun Demo").should("be.visible");
      cy.contains("demo@kleingeld.app").should("be.visible");
      // The badge alone: "Akun Demo" has the word too.
      cy.contains(/^Demo$/).should("be.visible");
    });
  });
});
