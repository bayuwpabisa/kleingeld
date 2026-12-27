import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { CategoryRow } from "../category-chart-data";
import { trendRows } from "../trend-chart-data";
import { CategoryBreakdownChart } from "./category-breakdown-chart";
import { MonthlyTrendChart } from "./monthly-trend-chart";

const TREND = trendRows([
  { month: "2026-11", income: 9_000_000, expense: 7_500_000 },
  { month: "2026-12", income: 0, expense: 3_315_500 },
]);

const CATEGORIES: CategoryRow[] = [
  {
    key: "cat-tagihan",
    label: "Tagihan",
    total: 2_830_000,
    count: 4,
    share: 0.85,
    shareLabel: "85%",
    valueLabel: "2,8 jt",
  },
  {
    key: "cat-makan",
    label: "Makan",
    total: 485_500,
    count: 12,
    share: 0.15,
    shareLabel: "15%",
    valueLabel: "485,5 rb",
  },
];

/**
 * Recharts draws each z-index layer as a `<g>` that React renders a portal
 * into, and React listens for focus events on every portal container.
 * Chromium puts an SVG element with focus listeners in the Tab order unless
 * it has tabindex="-1", so without it the dashboard had 8 unnamed Tab stops
 * with focus rings (audit F2, docs/plans/2026-11-21-a11y-security-audit.md).
 * jsdom does not apply that Chromium rule, so this checks the attribute that
 * keeps the layers out of the Tab order.
 */
function zIndexLayers(container: HTMLElement) {
  return [...container.querySelectorAll('g[class^="recharts-zIndex-layer"]')];
}

// jsdom has no layout and no ResizeObserver, so Recharts would measure its
// box as 0×0 and draw nothing. This file gives every element the size of a
// chart card's drawing area (600×288) for the duration of each test.
const WIDTH = 600;
const HEIGHT = 288;

class SizedResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe(target: Element) {
    const entry = {
      target,
      contentRect: DOMRectReadOnly.fromRect({ width: WIDTH, height: HEIGHT }),
      borderBoxSize: [{ inlineSize: WIDTH, blockSize: HEIGHT }],
      contentBoxSize: [{ inlineSize: WIDTH, blockSize: HEIGHT }],
      devicePixelContentBoxSize: [{ inlineSize: WIDTH, blockSize: HEIGHT }],
    } satisfies ResizeObserverEntry;
    this.callback([entry], this);
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  // Recharts 3.11.0 measured with getBoundingClientRect, 3.11.3 reads the
  // layout size (clientWidth/clientHeight); both are given.
  jest
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockReturnValue(DOMRect.fromRect({ width: WIDTH, height: HEIGHT }));
  jest
    .spyOn(HTMLElement.prototype, "clientWidth", "get")
    .mockReturnValue(WIDTH);
  jest
    .spyOn(HTMLElement.prototype, "clientHeight", "get")
    .mockReturnValue(HEIGHT);
  Object.defineProperty(globalThis, "ResizeObserver", {
    value: SizedResizeObserver,
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  Reflect.deleteProperty(globalThis, "ResizeObserver");
});

describe("chart layers and the Tab order", () => {
  it.each([
    ["Tren bulanan", () => <MonthlyTrendChart rows={TREND} />],
    [
      "Pengeluaran per kategori",
      () => <CategoryBreakdownChart rows={CATEGORIES} />,
    ],
  ])("keeps the %s chart's layers out of the Tab order", (_name, chart) => {
    const { container } = render(chart());

    const layers = zIndexLayers(container);
    // Guard: without layers the check below would pass on nothing.
    expect(layers.length).toBeGreaterThan(0);
    for (const layer of layers) {
      expect(layer).toHaveAttribute("tabindex", "-1");
    }
  });
});

// The tooltip is a live region, so this is what a screen reader says while
// the arrow keys move from bar to bar.
describe("reading a chart with the keyboard", () => {
  /** Waits until the tooltip is about `name`; a miss fails fast. */
  async function tooltipOf(name: string) {
    await waitFor(
      () => expect(screen.getByRole("status")).toHaveTextContent(name),
      { timeout: 1000 },
    );
    return within(screen.getByRole("status"));
  }

  it("reads both amounts of each month", async () => {
    const user = userEvent.setup();
    render(<MonthlyTrendChart rows={TREND} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    await user.tab();

    const november = await tooltipOf("November 2026");
    expect(
      november.getAllByRole("definition").map((amount) => amount.textContent),
    ).toStrictEqual([
      "Rp9.000.0009.000.000 rupiah",
      "Rp7.500.0007.500.000 rupiah",
    ]);

    await user.keyboard("{ArrowRight}");

    const december = await tooltipOf("Desember 2026");
    expect(december.getByText("0 rupiah")).toBeInTheDocument();
    expect(december.getByText("3.315.500 rupiah")).toBeInTheDocument();
  });

  it("reads each category's amount, count and share, the largest first", async () => {
    const user = userEvent.setup();
    render(<CategoryBreakdownChart rows={CATEGORIES} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    await user.tab();

    const tagihan = await tooltipOf("Tagihan");
    expect(tagihan.getByText("2.830.000 rupiah")).toBeInTheDocument();
    expect(
      tagihan.getByText("4 transaksi · 85% bulan ini"),
    ).toBeInTheDocument();

    await user.keyboard("{ArrowDown}");

    const makan = await tooltipOf("Makan");
    expect(makan.getByText("485.500 rupiah")).toBeInTheDocument();
    expect(makan.getByText("12 transaksi · 15% bulan ini")).toBeInTheDocument();
  });
});
