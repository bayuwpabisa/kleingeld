import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import NotFound, { metadata } from "@/app/not-found";

// Shown for every URL the app does not have (audit F1: the default page was
// in English inside a lang="id" document, with no main and no way back).
describe("Not found page", () => {
  it("says in Indonesian that the page does not exist", () => {
    render(<NotFound />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Halaman tidak ditemukan",
      }),
    ).toBeInTheDocument();
    expect(metadata.title).toBe("Halaman tidak ditemukan");
  });

  it("puts the content in the main landmark that the skip links target", () => {
    render(<NotFound />);

    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "konten");
    expect(main).toContainElement(screen.getByRole("heading", { level: 1 }));
  });

  it("offers a way back to the dashboard and the home page", () => {
    render(<NotFound />);

    expect(
      screen.getByRole("link", { name: "Buka Dashboard" }),
    ).toHaveAttribute("href", "/dashboard");
    expect(
      screen.getByRole("link", { name: "Kembali ke beranda" }),
    ).toHaveAttribute("href", "/");
  });

  it("has no axe violations", async () => {
    const { container } = render(<NotFound />);

    expect(await axe(container)).toHaveNoViolations();
  });
});
