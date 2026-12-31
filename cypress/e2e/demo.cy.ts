describe("demo account", () => {
  it("opens from the landing page on a filled dashboard", () => {
    cy.visit("/");
    cy.contains("button:visible", "Coba akun demo").click();

    // The server resets the demo data before it signs in.
    cy.location("pathname", { timeout: 30_000 }).should("eq", "/dashboard");
    cy.contains("h1:visible", "Dashboard");
    cy.contains("section:visible", "Ringkasan bulan ini")
      .invoke("prop", "innerText")
      .should("match", /Broken on purpose/)
      .and("match", /Pemasukan\s+Rp\s*\d/)
      .and("match", /Pengeluaran\s+Rp\s*\d/);
  });
});
