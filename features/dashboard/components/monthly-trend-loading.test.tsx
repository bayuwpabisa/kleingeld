import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";

import { transactionKeys } from "@/features/transactions/api/keys";
import type { MonthlyTotal } from "@/schemas/transaction";
import { renderWithProviders } from "@/test/render-with-providers";
import { CHART_LOAD_TIMEOUT } from "@/test/timeouts";

import { CHART_CONTENT_HEIGHT } from "./chart-card";
import { MonthlyTrend } from "./monthly-trend";

// The chart's code (Recharts) loads after the card (next/dynamic). Once it
// has loaded, every later render in this file gets it at once, so this file
// holds the one test that sees the card before it arrives.

const TODAY = "2026-11-23";
const MONTHS: MonthlyTotal[] = [
  { month: "2026-06", income: 10_578_000, expense: 6_571_000 },
  { month: "2026-07", income: 11_218_000, expense: 7_330_500 },
  { month: "2026-08", income: 11_532_500, expense: 6_249_500 },
  { month: "2026-09", income: 11_398_000, expense: 7_084_000 },
  { month: "2026-10", income: 8_500_000, expense: 6_295_500 },
  { month: "2026-11", income: 0, expense: 6_398_500 },
];
const SUMMARY =
  "Juni–November 2026. Pemasukan tertinggi Agustus 2026: 11.532.500 rupiah. " +
  "Pengeluaran tertinggi Juli 2026: 7.330.500 rupiah. " +
  "Bulan ini, November 2026: pemasukan 0 rupiah, pengeluaran 6.398.500 rupiah.";

const section = () => screen.getByRole("region", { name: "Tren bulanan" });
const toggle = () =>
  within(section()).getByRole("button", { name: /Lihat (tabel|grafik)/ });

it(
  "shows the summary and the table before the chart's code arrives, in a card that keeps its height",
  async () => {
    const server = new QueryClient();
    server.setQueryData(
      transactionKeys.trend({ from: "2026-06", to: "2026-11" }),
      MONTHS,
    );
    renderWithProviders(
      <HydrationBoundary state={dehydrate(server)}>
        <MonthlyTrend today={TODAY} />
      </HydrationBoundary>,
    );

    // The words and the legend are there at once; the bars' place is held.
    const figure = within(section()).getByRole("figure", { name: SUMMARY });
    expect(within(figure).getByText("Pemasukan")).toBeInTheDocument();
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
        name: "Pemasukan dan pengeluaran per bulan, Juni–November 2026",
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
