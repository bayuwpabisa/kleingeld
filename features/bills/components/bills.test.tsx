import {
  dehydrate,
  HydrationBoundary,
  onlineManager,
  QueryClient,
} from "@tanstack/react-query";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";

import { ApiError, apiFetch } from "@/lib/api/client";
import type { BillStatus } from "@/schemas/bill";
import {
  installmentBill,
  monthlyBill,
  paidThisMonth,
} from "@/test/bill-fixtures";
import { renderWithProviders } from "@/test/render-with-providers";

import { billKeys } from "../api/keys";
import { BillEditorProvider } from "./bill-editor";
import { Bills, BillsSkeleton } from "./bills";

jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual("@/lib/api/client"),
  apiFetch: jest.fn(),
}));

const fetchApi = jest.mocked(apiFetch);

const TODAY = "2026-11-29";
const PATH = `/api/bills?date=${TODAY}`;

const sewa = paidThisMonth(monthlyBill("Sewa kos", 1, { amount: 2_500_000 }));
const listrik = paidThisMonth(monthlyBill("Listrik PLN", 8), 356_000);
const paket = monthlyBill("Paket data", 10, { overdueCount: 1 });
const asuransi = monthlyBill("Asuransi", 5, {
  firstPeriod: "2026-12",
  paidCount: 0,
  next: { period: "2026-12", dueDate: "2026-12-05", installment: null },
  thisMonth: null,
});
const laptop = paidThisMonth(installmentBill("Cicilan laptop"));
const hp = installmentBill("Cicilan HP", {
  totalInstallments: 6,
  paidCount: 6,
  next: null,
  thisMonth: null,
});
// As GET /api/bills answers: earliest due first, paid-off last.
const BILLS = [paket, sewa, listrik, laptop, asuransi, hp];

// The page wraps them in the provider of the bill dialogs.
function BillsPage() {
  return (
    <BillEditorProvider>
      <Bills today={TODAY} />
    </BillEditorProvider>
  );
}

function serverState(rows: BillStatus[]) {
  const server = new QueryClient();
  server.setQueryData(billKeys.list(TODAY), rows);
  return dehydrate(server);
}

function renderHydrated(rows: BillStatus[]) {
  return renderWithProviders(
    <HydrationBoundary state={serverState(rows)}>
      <BillsPage />
    </HydrationBoundary>,
  );
}

const summary = () => screen.getByRole("region", { name: "Ringkasan tagihan" });
const list = (name: string) => screen.getByRole("list", { name });
const rows = (name: string) => within(list(name)).getAllByRole("listitem");
function row(listName: string, billName: string) {
  const found = rows(listName).find((item) =>
    within(item).queryByText(billName),
  );
  if (!found) throw new Error(`No row for ${billName} in ${listName}`);
  return found;
}

afterEach(() => {
  fetchApi.mockReset();
  act(() => onlineManager.setOnline(true));
});

describe("Bills with the server's data", () => {
  it("adds up this month without asking the API", () => {
    renderHydrated(BILLS);

    const text = summary().textContent;
    expect(text).toContain("Jatuh tempo bulan ini");
    expect(within(summary()).getByText("100.000 rupiah")).toBeInTheDocument();
    expect(text).toContain("1 tagihan belum dibayar");
    expect(text).toContain("Sudah dibayar");
    expect(within(summary()).getByText("3.456.000 rupiah")).toBeInTheDocument();
    expect(text).toContain("3 dari 4 tagihan");
    expect(text).toContain("Cicilan aktif");
    expect(text).toContain("1 cicilan");
    expect(within(summary()).getByText("2.400.000 rupiah")).toBeInTheDocument();
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it("lists what is still to pay with its due date, late ones in red", () => {
    renderHydrated(BILLS);

    expect(
      rows("Belum dibayar").map(
        (item) => within(item).getByRole("heading").textContent,
      ),
    ).toStrictEqual(["Paket data", "Asuransi"]);

    const late = row("Belum dibayar", "Paket data");
    expect(within(late).getByText("10")).toBeInTheDocument();
    expect(within(late).getByText("Nov")).toBeInTheDocument();
    // Late is told by an icon and words, not by the colour only.
    const status = within(late).getByText("Terlambat 19 hari");
    expect(status.closest("p")).toHaveClass("text-danger");
    expect(status.closest("p")?.querySelector("svg")).toBeInTheDocument();
    expect(late).toHaveTextContent("Tagihan bulanan");
    expect(within(late).getByText("100.000 rupiah")).toBeInTheDocument();

    const ahead = row("Belum dibayar", "Asuransi");
    expect(ahead).toHaveTextContent("Jatuh tempo 5 Des");
    expect(
      within(ahead).getByText("Jatuh tempo 5 Des").closest("p"),
    ).not.toHaveClass("text-danger");
  });

  it("lists this month's payments with the day and amount paid", () => {
    renderHydrated(BILLS);

    expect(
      rows("Sudah dibayar bulan ini").map(
        (item) => within(item).getByRole("heading").textContent,
      ),
    ).toStrictEqual(["Sewa kos", "Listrik PLN", "Cicilan laptop"]);
    const paid = row("Sudah dibayar bulan ini", "Listrik PLN");
    expect(paid).toHaveTextContent("Dibayar 8 Nov · Tagihan bulanan");
    // What was paid, not the bill's amount.
    expect(within(paid).getByText("356.000 rupiah")).toBeInTheDocument();
    expect(row("Sudah dibayar bulan ini", "Cicilan laptop")).toHaveTextContent(
      "Dibayar 12 Nov · angsuran 8 dari 12",
    );
  });

  it("shows how far each installment is, paid-off ones too", () => {
    renderHydrated(BILLS);

    expect(
      screen.getByRole("meter", { name: "Cicilan laptop" }),
    ).toHaveAttribute("aria-valuetext", "66% lunas");
    const laptopCard = row("Cicilan", "Cicilan laptop");
    expect(laptopCard).toHaveTextContent("8 dari 12 angsuran dibayar");
    expect(laptopCard).toHaveTextContent("Sisa");
    expect(
      within(laptopCard).getByText("2.400.000 rupiah"),
    ).toBeInTheDocument();
    expect(laptopCard).toHaveTextContent("Jatuh tempo 12 Des");
    expect(within(laptopCard).getByText("600.000 rupiah")).toBeInTheDocument();

    const meter = screen.getByRole("meter", { name: "Cicilan HP" });
    expect(meter).toHaveAttribute("aria-valuetext", "Lunas");
    expect(meter).toHaveAttribute("aria-valuenow", "100");
    const hpCard = row("Cicilan", "Cicilan HP");
    expect(hpCard).toHaveTextContent("6 dari 6 angsuran dibayar");
    expect(hpCard).toHaveTextContent("Semua angsuran sudah dibayar");
  });

  it("never cuts off an amount, only the words around it", () => {
    // DESIGN.md › Konten ekstrem: names and notes end in "…" on a narrow
    // line, amounts do not. jsdom has no layout, so this checks that no
    // amount sits inside an element that cuts its text.
    renderHydrated(BILLS);

    const amounts = screen.getAllByText(/ rupiah$/);
    expect(amounts.length).toBeGreaterThan(10);
    for (const amount of amounts) {
      expect(amount.closest(".truncate")).toBeNull();
    }
  });

  it("says so when a section has nothing in it", () => {
    renderHydrated([sewa]);

    expect(
      screen.getByText("Semua tagihan bulan ini sudah dibayar."),
    ).toBeInTheDocument();
    expect(screen.getByText("Belum ada cicilan.")).toBeInTheDocument();
    expect(summary()).toHaveTextContent("Semua sudah dibayar");
    expect(summary()).toHaveTextContent("0 cicilan");
  });

  it("says when nothing was paid yet this month", () => {
    renderHydrated([paket]);
    expect(
      screen.getByText("Belum ada tagihan yang dibayar bulan ini."),
    ).toBeInTheDocument();
  });

  it("explains what bills are for when there are none", () => {
    renderHydrated([]);
    expect(
      screen.getByText(
        "Belum ada tagihan. Catat tagihan rutin dan cicilan supaya tidak telat bayar.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Ringkasan tagihan" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tambah tagihan" }),
    ).toBeInTheDocument();
  });

  it("loads again after a change elsewhere", async () => {
    const { queryClient } = renderHydrated([paket]);
    expect(rows("Belum dibayar")).toHaveLength(1);

    fetchApi.mockResolvedValueOnce([paidThisMonth(paket)]);
    await act(() => queryClient.invalidateQueries({ queryKey: billKeys.all }));

    expect(
      await screen.findByText("Semua tagihan bulan ini sudah dibayar."),
    ).toBeInTheDocument();
    expect(row("Sudah dibayar bulan ini", "Paket data")).toBeInTheDocument();
  });

  it("has no axe violations, with and without bills", async () => {
    for (const data of [BILLS, [sewa], []]) {
      const { container, unmount } = renderHydrated(data);
      expect(await axe(container)).toHaveNoViolations();
      unmount();
    }
  });
});

describe("Bills without the server's data", () => {
  it("shows the skeleton, then loads the bills from the API", async () => {
    fetchApi.mockResolvedValueOnce(BILLS);
    renderWithProviders(<BillsPage />);

    expect(summary()).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("Paket data")).not.toBeInTheDocument();

    expect(await screen.findByText("Paket data")).toBeInTheDocument();
    expect(summary()).toHaveAttribute("aria-busy", "false");
    expect(fetchApi).toHaveBeenCalledWith(PATH, {
      signal: expect.any(AbortSignal),
    });
  });

  it("offers to try again when loading fails", async () => {
    fetchApi.mockRejectedValueOnce(
      new ApiError({ status: 500, code: "unknown", message: "x" }),
    );
    renderWithProviders(<BillsPage />);

    expect(
      await screen.findByText(
        "Tagihan gagal dimuat. Periksa koneksi lalu coba lagi.",
      ),
    ).toBeInTheDocument();

    fetchApi.mockResolvedValueOnce(BILLS);
    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));

    expect(await screen.findByText("Paket data")).toBeInTheDocument();
  });

  it("says it waits for the connection while offline", async () => {
    act(() => onlineManager.setOnline(false));
    renderWithProviders(<BillsPage />);

    expect(
      await screen.findByText(
        "Kamu sedang offline. Tagihan dimuat otomatis saat koneksi kembali.",
      ),
    ).toBeInTheDocument();
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it("has the same shape in the page's Suspense fallback", () => {
    renderWithProviders(<BillsSkeleton />);
    expect(summary()).toHaveAttribute("aria-busy", "true");
    for (const name of [
      "Belum dibayar",
      "Sudah dibayar bulan ini",
      "Cicilan",
    ]) {
      expect(screen.getByRole("region", { name })).toHaveAttribute(
        "aria-busy",
        "true",
      );
    }
  });
});
