import { render } from "@testing-library/react";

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
