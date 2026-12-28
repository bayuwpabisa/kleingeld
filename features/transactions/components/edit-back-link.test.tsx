import { render, screen } from "@testing-library/react";

import { setUrl } from "@/test/url-navigation";

import { EditBackLink } from "./edit-back-link";

jest.mock("next/navigation", () => jest.requireActual("@/test/url-navigation"));

describe("EditBackLink", () => {
  it("goes back to the search the page was opened from", () => {
    setUrl("/transactions/abc/edit?q=kopi&type=expense");
    render(<EditBackLink />);

    expect(screen.getByRole("link", { name: "Transaksi" })).toHaveAttribute(
      "href",
      "/transactions?q=kopi&type=expense",
    );
  });

  it("goes back to the plain list without a search", () => {
    setUrl("/transactions/abc/edit");
    render(<EditBackLink />);

    expect(screen.getByRole("link", { name: "Transaksi" })).toHaveAttribute(
      "href",
      "/transactions",
    );
  });
});
