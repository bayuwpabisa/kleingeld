import {
  dehydrate,
  HydrationBoundary,
  onlineManager,
  QueryClient,
} from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { Activity, type ReactNode } from "react";

import { billKeys } from "@/features/bills/api/keys";
import { useCreateTransaction } from "@/features/transactions/api/use-create-transaction";
import { ApiError, apiFetch } from "@/lib/api/client";
import { billPaymentSchema, type BillStatus } from "@/schemas/bill";
import type { TransactionDto } from "@/schemas/transaction";
import {
  installmentBill,
  monthlyBill,
  paidThisMonth,
} from "@/test/bill-fixtures";
import { nextFrame } from "@/test/next-frame";
import { renderWithProviders } from "@/test/render-with-providers";

import { BillOverview, BillOverviewSkeleton } from "./bill-overview";

jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual("@/lib/api/client"),
  apiFetch: jest.fn(),
}));

const fetchApi = jest.mocked(apiFetch);

const TODAY = "2026-11-29";
const LIST_PATH = `/api/bills?date=${TODAY}`;

const LISTRIK = monthlyBill("Listrik PLN", 8, { overdueCount: 1 });
const PAKET = monthlyBill("Paket data", 10, { overdueCount: 1 });
const LAPTOP = installmentBill("Cicilan laptop", { overdueCount: 1 });
const ASURANSI = monthlyBill("Asuransi", 30);
const SEWA = paidThisMonth(monthlyBill("Sewa kos", 1));

// As GET /api/bills answers: earliest due first.
const BILLS = [LISTRIK, PAKET, LAPTOP, ASURANSI, SEWA];

function serverState(rows: BillStatus[]) {
  const server = new QueryClient();
  server.setQueryData(billKeys.list(TODAY), rows);
  return dehydrate(server);
}

function renderHydrated(rows: BillStatus[], extra?: ReactNode) {
  return renderWithProviders(
    <HydrationBoundary state={serverState(rows)}>
      <BillOverview today={TODAY} />
      {extra}
    </HydrationBoundary>,
  );
}

const section = () => screen.getByRole("region", { name: "Tagihan terdekat" });
const headings = () =>
  within(section())
    .queryAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);
function item(name: string) {
  const found = within(section())
    .getAllByRole("listitem")
    .find((li) => within(li).queryByRole("heading", { name }));
  if (!found) throw new Error(`No bill ${name} on the card`);
  return found;
}

let bills: BillStatus[];
/** What a bill turns into once paid; this month paid when not given. */
let afterPay: Map<string, BillStatus>;

const PAYMENT_ID = "0b6e5f00-0000-4000-8000-00000000abcd";

/**
 * A tiny API: the list, paying a bill's month (one payment's transaction),
 * and deleting that transaction, which puts the bill back as it was.
 */
function serveApi() {
  let beforePayment: BillStatus | undefined;
  fetchApi.mockImplementation(async (path, init) => {
    const method = init?.method ?? "GET";
    if (path === LIST_PATH) return bills;
    const [, , resource, id, sub] = path.split("/");
    if (method === "DELETE" && resource === "transactions" && id) {
      const before = beforePayment;
      if (id !== PAYMENT_ID || !before) throw new Error(`No transaction ${id}`);
      bills = bills.map((b) => (b.id === before.id ? before : b));
      beforePayment = undefined;
      return undefined;
    }
    if (method === "POST" && resource === "bills" && sub === "payments") {
      const payment = billPaymentSchema.parse(JSON.parse(String(init?.body)));
      const bill = bills.find((b) => b.id === id);
      if (!bill) throw new Error(`No bill ${id}`);
      const paid = afterPay.get(bill.id) ?? paidThisMonth(bill, payment.amount);
      beforePayment = bill;
      bills = bills.map((b) => (b.id === id ? paid : b));
      const created: TransactionDto = {
        id: PAYMENT_ID,
        type: "expense",
        amount: payment.amount,
        date: payment.date,
        note: bill.name,
        category: bill.category,
        bill: { id: bill.id, period: payment.period, name: bill.name },
        createdAt: `${TODAY}T05:00:00.000Z`,
        updatedAt: `${TODAY}T05:00:00.000Z`,
      };
      return created;
    }
    throw new Error(`Unexpected ${method} ${path}`);
  });
}

beforeEach(() => {
  bills = BILLS;
  afterPay = new Map();
});

afterEach(() => {
  fetchApi.mockReset();
  act(() => onlineManager.setOnline(true));
});

async function payFromCard(name: string) {
  await userEvent.click(
    within(section()).getByRole("button", { name: `Bayar ${name}` }),
  );
  const dialog = await screen.findByRole("dialog", {
    name: "Tandai sudah dibayar?",
  });
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Tandai dibayar" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
}

describe("BillOverview with the server's data", () => {
  it("shows the three bills due first, late ones first, without asking the API", () => {
    renderHydrated(BILLS);

    expect(headings()).toStrictEqual([
      "Listrik PLN",
      "Paket data",
      "Cicilan laptop",
    ]);
    expect(
      within(section())
        .getAllByRole("button", { name: /^Bayar / })
        .map((button) => button.getAttribute("aria-label")),
    ).toStrictEqual([
      "Bayar Listrik PLN",
      "Bayar Paket data",
      "Bayar Cicilan laptop",
    ]);
    expect(section()).toHaveAttribute("aria-busy", "false");
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it("shows when each is due, its kind and its amount", () => {
    renderHydrated(BILLS);

    const paket = within(item("Paket data"));
    expect(paket.getByText("Terlambat 19 hari").closest("p")).toHaveClass(
      "text-danger",
    );
    expect(item("Paket data")).toHaveTextContent("Tagihan bulanan");
    expect(paket.getByText("100.000 rupiah")).toBeInTheDocument();
    const laptop = within(item("Cicilan laptop"));
    expect(item("Cicilan laptop")).toHaveTextContent("Cicilan 8 dari 12");
    expect(laptop.getByText("600.000 rupiah")).toBeInTheDocument();
    expect(within(section()).getAllByRole("listitem")).toHaveLength(3);
  });

  it("leaves out the bills already paid this month", () => {
    renderHydrated([ASURANSI, SEWA]);
    expect(headings()).toStrictEqual(["Asuransi"]);
    expect(item("Asuransi")).toHaveTextContent("Jatuh tempo besok");
  });

  it("names its ids after the dashboard, apart from the Bills page", () => {
    // The Bills page, hidden by <Activity> once left, keeps its ids.
    renderHydrated(BILLS);
    for (const button of within(section()).getAllByRole("button", {
      name: /^Bayar /,
    })) {
      expect(button.id).toMatch(/^bill-dashboard-/);
    }
  });

  it("links to the Bills page", () => {
    renderHydrated(BILLS);
    expect(
      within(section()).getByRole("link", { name: "Lihat semua" }),
    ).toHaveAttribute("href", "/bills");
  });

  it("points to the Bills page when there are no bills", () => {
    renderHydrated([]);
    expect(
      within(section()).getByText("Belum ada tagihan."),
    ).toBeInTheDocument();
    expect(
      within(section()).getByRole("link", { name: "Catat tagihan" }),
    ).toHaveAttribute("href", "/bills");
    expect(within(section()).queryByRole("list")).not.toBeInTheDocument();
  });

  it("says so when every bill of the month is paid", () => {
    renderHydrated([SEWA]);
    expect(
      within(section()).getByText("Semua tagihan bulan ini sudah dibayar."),
    ).toBeInTheDocument();
    expect(within(section()).queryByRole("list")).not.toBeInTheDocument();
  });

  it("loads again after a transaction is saved", async () => {
    fetchApi.mockImplementation(async (path, init) => {
      if (init?.method === "POST") {
        return {
          id: "0b6e5f00-0000-4000-8000-00000000abce",
          type: "expense",
          amount: 350_000,
          date: TODAY,
          note: null,
          category: LISTRIK.category,
          bill: null,
          createdAt: `${TODAY}T05:00:00.000Z`,
          updatedAt: `${TODAY}T05:00:00.000Z`,
        };
      }
      if (path === LIST_PATH) {
        return BILLS.map((b) => (b === LISTRIK ? paidThisMonth(b) : b));
      }
      // The transaction lists and budgets refetch too; not shown here.
      return [];
    });
    function AddButton() {
      const create = useCreateTransaction();
      return (
        <button
          onClick={() =>
            create.mutate({
              type: "expense",
              categoryId: LISTRIK.category.id,
              amount: 350_000,
              date: TODAY,
              note: null,
            })
          }
        >
          Tambah
        </button>
      );
    }
    renderHydrated(BILLS, <AddButton />);

    await userEvent.click(screen.getByRole("button", { name: "Tambah" }));

    await waitFor(() =>
      expect(headings()).toStrictEqual([
        "Paket data",
        "Cicilan laptop",
        "Asuransi",
      ]),
    );
  });

  it("pays from the card, then moves focus to its heading", async () => {
    // Listrik PLN leaves the card once paid, its Bayar with it.
    serveApi();
    renderHydrated(BILLS);
    await payFromCard("Listrik PLN");

    expect(
      await screen.findByText("Tagihan ditandai dibayar. Transaksi dibuat."),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(headings()).toStrictEqual([
        "Paket data",
        "Cicilan laptop",
        "Asuransi",
      ]),
    );
    expect(
      fetchApi.mock.calls
        .filter(([, init]) => init?.method === "POST")
        .map(([path]) => path),
    ).toStrictEqual([`/api/bills/${LISTRIK.id}/payments`]);
    await waitFor(() =>
      expect(
        within(section()).getByRole("heading", {
          level: 2,
          name: "Tagihan terdekat",
        }),
      ).toHaveFocus(),
    );
  });

  // The heading stays when Urungkan puts the bill back, so the focus that
  // Urungkan returned to it is not lost and stays (plan 2026-11-23, U2a).
  it("keeps focus on its heading when the payment is undone", async () => {
    serveApi();
    renderHydrated(BILLS);
    await payFromCard("Listrik PLN");
    const heading = within(section()).getByRole("heading", {
      level: 2,
      name: "Tagihan terdekat",
    });
    await waitFor(() => expect(heading).toHaveFocus());

    await userEvent.keyboard("{F8}");
    expect(screen.getByRole("button", { name: "Urungkan" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await screen.findByText("Tagihan kembali belum dibayar");
    await waitFor(() =>
      expect(headings()).toStrictEqual([
        "Listrik PLN",
        "Paket data",
        "Cicilan laptop",
      ]),
    );
    await nextFrame();
    await nextFrame();
    expect(heading).toHaveFocus();
  });

  it("keeps focus on Bayar while the bill is still among the first three", async () => {
    // October paid, November still late: Paket data stays on the card.
    serveApi();
    bills = BILLS.map((b) =>
      b === PAKET
        ? {
            ...b,
            next: {
              period: "2026-10",
              dueDate: "2026-10-10",
              installment: null,
            },
            overdueCount: 2,
          }
        : b,
    );
    afterPay.set(PAKET.id, PAKET);
    renderHydrated(bills);
    await payFromCard("Paket data");

    await waitFor(() =>
      expect(
        within(item("Paket data")).getByText("Terlambat 19 hari"),
      ).toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(
        within(section()).getByRole("button", { name: "Bayar Paket data" }),
      ).toHaveFocus(),
    );
  });

  it("is closed again when the dashboard was hidden and shown", async () => {
    const page = (mode: "visible" | "hidden") => (
      <HydrationBoundary state={serverState(BILLS)}>
        <Activity mode={mode}>
          <BillOverview today={TODAY} />
        </Activity>
      </HydrationBoundary>
    );
    const { rerender } = renderWithProviders(page("visible"));
    await userEvent.click(
      within(section()).getByRole("button", { name: "Bayar Paket data" }),
    );
    await screen.findByRole("dialog", { name: "Tandai sudah dibayar?" });

    rerender(page("hidden"));
    rerender(page("visible"));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("has no axe violations, with bills, without, all paid and paying", async () => {
    for (const rows of [BILLS, [], [SEWA]]) {
      const { container, unmount } = renderHydrated(rows);
      expect(await axe(container)).toHaveNoViolations();
      unmount();
    }
    const { container } = renderHydrated(BILLS);
    await userEvent.click(
      within(section()).getByRole("button", { name: "Bayar Paket data" }),
    );
    await screen.findByRole("dialog", { name: "Tandai sudah dibayar?" });
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("BillOverview without the server's data", () => {
  it("shows the skeleton, then loads the bills from the API", async () => {
    fetchApi.mockResolvedValueOnce(BILLS);
    renderWithProviders(<BillOverview today={TODAY} />);

    expect(section()).toHaveAttribute("aria-busy", "true");
    expect(within(section()).queryByRole("heading", { level: 3 })).toBeNull();

    expect(
      await within(section()).findByRole("heading", { name: "Listrik PLN" }),
    ).toBeInTheDocument();
    expect(section()).toHaveAttribute("aria-busy", "false");
    expect(fetchApi).toHaveBeenCalledWith(LIST_PATH, {
      signal: expect.any(AbortSignal),
    });
  });

  it("offers to try again when loading fails", async () => {
    fetchApi.mockRejectedValueOnce(
      new ApiError({ status: 500, code: "unknown", message: "x" }),
    );
    renderWithProviders(<BillOverview today={TODAY} />);

    expect(await within(section()).findByRole("alert")).toHaveTextContent(
      "Tagihan gagal dimuat. Periksa koneksi lalu coba lagi.",
    );

    fetchApi.mockResolvedValueOnce(BILLS);
    await userEvent.click(
      within(section()).getByRole("button", { name: "Coba lagi" }),
    );

    expect(
      await within(section()).findByRole("heading", { name: "Listrik PLN" }),
    ).toBeInTheDocument();
  });

  it("says it waits for the connection while offline", () => {
    act(() => onlineManager.setOnline(false));
    renderWithProviders(<BillOverview today={TODAY} />);

    expect(
      within(section()).getByText(
        "Kamu sedang offline. Tagihan dimuat otomatis saat koneksi kembali.",
      ),
    ).toBeInTheDocument();
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it("has the same frame in the page's Suspense fallback", () => {
    renderWithProviders(<BillOverviewSkeleton />);
    expect(section()).toHaveAttribute("aria-busy", "true");
    expect(
      within(section()).getByRole("link", { name: "Lihat semua" }),
    ).toBeInTheDocument();
  });
});
