import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";

import { transactionKeys } from "@/features/transactions/api/keys";
import type { CategoryTotal } from "@/schemas/transaction";
import { renderWithProviders } from "@/test/render-with-providers";
import { CHART_LOAD_TIMEOUT } from "@/test/timeouts";

import { monthCategoriesQuery } from "../dashboard-queries";
import { CategoryBreakdown } from "./category-breakdown";
import { CHART_CONTENT_HEIGHT } from "./chart-card";

// The chart's code (Recharts) loads after the card (next/dynamic). Once it
// has loaded, every later render in this file gets it at once, so this file
// holds the one test that sees the card before it arrives.

const TODAY = "2026-11-23";
const TOTALS: CategoryTotal[] = [
  {
    category: {
      id: "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f",
      name: "Makan",
      icon: "utensils",
    },
    total: 1_080_500,
    count: 30,
  },
];

const section = () =>
  screen.getByRole("region", { name: "Pengeluaran per kategori" });
const toggle = () =>
  within(section()).getByRole("button", { name: /Lihat (tabel|grafik)/ });

it(
  "shows the summary and the table before the chart's code arrives, in a card that keeps its height",
  async () => {
    const server = new QueryClient();
    server.setQueryData(
      transactionKeys.byCategory(monthCategoriesQuery(TODAY)),
      TOTALS,
    );
    renderWithProviders(
      <HydrationBoundary state={dehydrate(server)}>
        <CategoryBreakdown today={TODAY} />
      </HydrationBoundary>,
    );

    const figure = within(section()).getByRole("figure", {
      name: "Pengeluaran November 2026: total 1.080.500 rupiah. Semuanya Makan.",
    });
    const placeholder = within(figure).getByTestId("chart-loading");
    expect(placeholder).toHaveAttribute("aria-hidden", "true");
    // jsdom has no layout: the placeholder fills the content box, and the box
    // has the fixed height every state of the card shares.
    expect(placeholder).toHaveClass("h-full");
    const box = document.getElementById(
      toggle().getAttribute("aria-controls") ?? "",
    );
    expect(box).toHaveClass(CHART_CONTENT_HEIGHT);
    expect(box).toContainElement(placeholder);

    // The table needs no chart code.
    fireEvent.click(toggle());
    expect(
      within(section()).getByRole("table", {
        name: "Pengeluaran per kategori, November 2026",
      }),
    ).toBeInTheDocument();
    fireEvent.click(toggle());

    // jsdom draws no bars; the chart's wrapper is what arrives.
    await waitFor(
      () =>
        expect(
          within(section())
            .getByRole("figure")
            .querySelector(".recharts-wrapper"),
        ).not.toBeNull(),
      { timeout: CHART_LOAD_TIMEOUT },
    );
    expect(
      within(section()).queryByTestId("chart-loading"),
    ).not.toBeInTheDocument();
  },
  CHART_LOAD_TIMEOUT,
);
