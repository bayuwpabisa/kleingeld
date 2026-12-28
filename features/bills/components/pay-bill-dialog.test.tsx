import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { Activity } from "react";

import { ApiError, apiFetch } from "@/lib/api/client";
import { addMonths } from "@/lib/date";
import {
  billPaymentSchema,
  type BillPaymentInput,
  type BillStatus,
} from "@/schemas/bill";
import type { TransactionDto } from "@/schemas/transaction";
import {
  installmentBill,
  monthlyBill,
  paidThisMonth,
} from "@/test/bill-fixtures";
import { renderWithProviders } from "@/test/render-with-providers";

import { billKeys } from "../api/keys";
import { billSchedule, dueDateOf } from "../bill-schedule";
import { BillEditorProvider } from "./bill-editor";
import { Bills } from "./bills";

jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual("@/lib/api/client"),
  apiFetch: jest.fn(),
}));

const fetchApi = jest.mocked(apiFetch);

const TODAY = "2026-11-29";
const LIST_PATH = `/api/bills?date=${TODAY}`;

const PAKET_ID = "0b6e5f00-0000-4000-8000-000000000001";
const SEWA_ID = "0b6e5f00-0000-4000-8000-000000000002";
const LAPTOP_ID = "0b6e5f00-0000-4000-8000-000000000003";

let bills: BillStatus[];
/** When set, GET /api/bills fails (500). */
let listFails: boolean;

/**
 * The bill with every month up to `last` paid, besides this month's payment
 * if it has one. What is next comes from the app's own schedule: nothing,
 * once an installment's last month is paid.
 */
function paidThrough(bill: BillStatus, last: string): BillStatus {
  const payments = bill.thisMonth?.payment ? [bill.thisMonth.payment] : [];
  for (
    let period = bill.firstPeriod;
    period <= last;
    period = addMonths(period, 1)
  ) {
    payments.push({
      period,
      transactionId: `payment-${period}`,
      amount: bill.amount,
      date: dueDateOf(period, bill.dueDay),
    });
  }
  return { ...bill, ...billSchedule(bill, payments, TODAY) };
}

/** The bill once `payment` is recorded, for this month or another one. */
function afterPayment(bill: BillStatus, payment: BillPaymentInput) {
  return payment.period === bill.thisMonth?.period
    ? paidThisMonth(bill, payment.amount)
    : paidThrough(bill, payment.period);
}

function conflict(message: string) {
  return new ApiError({
    status: 409,
    code: "conflict",
    message,
    fieldErrors: { period: [message] },
  });
}

// A tiny in-memory API: a payment marks November paid, deleting its
// transaction puts the bill back as it was.
beforeEach(() => {
  bills = [
    monthlyBill("Paket data", 10, { id: PAKET_ID, overdueCount: 1 }),
    paidThisMonth(monthlyBill("Sewa kos", 1, { id: SEWA_ID })),
    installmentBill("Cicilan laptop", {
      id: LAPTOP_ID,
      paidCount: 11,
      overdueCount: 1,
      next: { period: "2026-11", dueDate: "2026-11-12", installment: 12 },
    }),
  ];
  listFails = false;
  const unpaid = new Map<string, BillStatus>();
  fetchApi.mockImplementation(async (path, init) => {
    const method = init?.method ?? "GET";
    const body: unknown = init?.body
      ? JSON.parse(String(init.body))
      : undefined;
    if (path === LIST_PATH) {
      if (listFails) {
        throw new ApiError({ status: 500, code: "unknown", message: "x" });
      }
      return bills;
    }
    const [, , resource, id, sub] = path.split("/");
    if (method === "POST" && resource === "bills" && sub === "payments") {
      const payment = billPaymentSchema.parse(body);
      const bill = bills.find((b) => b.id === id);
      if (!bill) throw new Error(`No bill ${id}`);
      if (bill.next?.period !== payment.period) {
        throw conflict(
          "Periode ini sudah dibayar atau bukan giliran berikutnya",
        );
      }
      const paid = afterPayment(bill, payment);
      const transactionId =
        payment.period === paid.thisMonth?.period
          ? (paid.thisMonth.payment?.transactionId ?? "")
          : `0b6e5f00-0000-4000-8000-0000${payment.period.replace("-", "")}00`;
      unpaid.set(transactionId, bill);
      bills = bills.map((b) => (b.id === id ? paid : b));
      const created: TransactionDto = {
        id: transactionId,
        type: "expense",
        amount: payment.amount,
        date: payment.date,
        note: bill.name,
        category: bill.category,
        bill: { id: bill.id, period: payment.period, name: bill.name },
        createdAt: "2026-11-29T05:00:00.000Z",
        updatedAt: "2026-11-29T05:00:00.000Z",
      };
      return created;
    }
    if (method === "DELETE" && resource === "transactions" && id) {
      const before = unpaid.get(id);
      if (!before) throw new Error(`No transaction ${id}`);
      bills = bills.map((b) => (b.id === before.id ? before : b));
      return undefined;
    }
    throw new Error(`Unexpected ${method} ${path}`);
  });
});

afterEach(() => fetchApi.mockReset());

function page() {
  return (
    <BillEditorProvider>
      <Bills today={TODAY} />
    </BillEditorProvider>
  );
}

const setup = () => renderWithProviders(page());

/** A request the test answers later, to see the busy state in between. */
function holdNext(method: "POST" | "DELETE") {
  const answer = fetchApi.getMockImplementation();
  let held: { release: () => void; fail: (error: unknown) => void } | null =
    null;
  fetchApi.mockImplementation((path, init) => {
    if ((init?.method ?? "GET") !== method || !answer) {
      return answer ? answer(path, init) : Promise.reject(new Error("none"));
    }
    return new Promise((resolve, reject) => {
      held = { release: () => resolve(answer(path, init)), fail: reject };
    });
  });
  function request() {
    if (!held) throw new Error(`No ${method} was sent`);
    return held;
  }
  return {
    release: () => request().release(),
    fail: (error: unknown) => request().fail(error),
  };
}

/** Lets the frames requested so far run (focus moves after the dialog closed). */
async function nextFrames() {
  for (let frame = 0; frame < 2; frame += 1) {
    await act(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
    );
  }
}

/** After a payment: the dialog is gone and the focus had its frame to move. */
async function dialogClosed() {
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await nextFrames();
}

const writes = (method: string) =>
  fetchApi.mock.calls.filter(([, init]) => init?.method === method);

const unpaidList = () => screen.getByRole("list", { name: "Belum dibayar" });
const paidList = () =>
  screen.queryByRole("list", { name: "Sudah dibayar bulan ini" });

async function openPay(name: string) {
  const button = await screen.findByRole("button", { name: `Bayar ${name}` });
  await userEvent.click(button);
  const dialog = await screen.findByRole("dialog", {
    name: "Tandai sudah dibayar?",
  });
  return { dialog, button };
}

const amountField = (dialog: HTMLElement) =>
  within(dialog).getByRole("textbox", { name: "Nominal" });
const dateField = (dialog: HTMLElement) =>
  within(dialog).getByLabelText("Tanggal bayar");
const confirm = (dialog: HTMLElement) =>
  userEvent.click(
    within(dialog).getByRole("button", { name: "Tandai dibayar" }),
  );

describe("Bayar", () => {
  it("is offered on every bill still to pay, not on paid ones", async () => {
    setup();
    await screen.findByRole("button", { name: "Bayar Paket data" });

    expect(
      within(unpaidList())
        .getAllByRole("button", { name: /^Bayar / })
        .map((button) => button.getAttribute("aria-label")),
    ).toStrictEqual(["Bayar Paket data", "Bayar Cicilan laptop"]);
    expect(
      within(unpaidList()).getAllByRole("button", { name: /^Bayar / })[0],
    ).toHaveTextContent("Bayar");
    const paid = paidList();
    if (!paid) throw new Error("No paid list");
    expect(
      within(paid).queryByRole("button", { name: /^Bayar / }),
    ).not.toBeInTheDocument();
  });

  it("asks about the oldest unpaid month, with the transaction it adds", async () => {
    setup();
    const { dialog } = await openPay("Paket data");

    expect(dialog).toHaveTextContent("Paket data");
    // The month first: on a narrow sheet the kind may wrap, never the month.
    const month = within(dialog).getByText("November 2026 · Tagihan bulanan");
    expect(month).not.toHaveClass("truncate");
    const preview = within(dialog).getByRole("region", {
      name: "Transaksi yang akan dibuat",
    });
    expect(preview).toHaveTextContent("TipePengeluaran");
    expect(preview).toHaveTextContent("KategoriTagihan");
    expect(amountField(dialog)).toHaveValue("100.000");
    expect(dateField(dialog)).toHaveValue(TODAY);
    expect(dialog).toHaveTextContent(
      "Tagihan berikutnya jatuh tempo 10 Des 2026.",
    );
  });

  it("names a late month and the installment it pays", async () => {
    bills = bills.map((bill) =>
      bill.id === PAKET_ID
        ? {
            ...bill,
            next: {
              period: "2026-10",
              dueDate: "2026-10-10",
              installment: null,
            },
            overdueCount: 2,
          }
        : bill,
    );
    setup();
    const paket = await openPay("Paket data");
    expect(paket.dialog).toHaveTextContent("Oktober 2026 · Tagihan bulanan");
    expect(paket.dialog).toHaveTextContent(
      "Setelah ini, November 2026 masih terlambat.",
    );
    await userEvent.click(
      within(paket.dialog).getByRole("button", { name: "Batal" }),
    );

    const laptop = await openPay("Cicilan laptop");
    expect(laptop.dialog).toHaveTextContent(
      "November 2026 · Cicilan 12 dari 12",
    );
    expect(laptop.dialog).toHaveTextContent(
      "Ini angsuran terakhir. Cicilan lunas setelah dibayar.",
    );
  });

  it("records the month with the amount and date given, then moves the bill", async () => {
    setup();
    const { dialog } = await openPay("Paket data");
    await userEvent.clear(amountField(dialog));
    await userEvent.type(amountField(dialog), "95000");
    await userEvent.clear(dateField(dialog));
    await userEvent.type(dateField(dialog), "2026-11-28");
    await confirm(dialog);

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(
      writes("POST").map(([path, init]) => [
        path,
        JSON.parse(String(init?.body)),
      ]),
    ).toStrictEqual([
      [
        `/api/bills/${PAKET_ID}/payments`,
        { period: "2026-11", date: "2026-11-28", amount: 95_000 },
      ],
    ]);
    expect(
      await screen.findByText("Tagihan ditandai dibayar. Transaksi dibuat."),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        within(unpaidList()).queryByRole("button", {
          name: "Bayar Paket data",
        }),
      ).not.toBeInTheDocument(),
    );
    const paid = paidList();
    if (!paid) throw new Error("No paid list");
    expect(within(paid).getByText("95.000 rupiah")).toBeInTheDocument();
  });

  it("pays a late month first, not this one", async () => {
    // October is unpaid too; this month's row stays until it is paid.
    bills = bills.map((bill) =>
      bill.id === PAKET_ID
        ? {
            ...bill,
            next: {
              period: "2026-10",
              dueDate: "2026-10-10",
              installment: null,
            },
            overdueCount: 2,
          }
        : bill,
    );
    setup();
    const { dialog } = await openPay("Paket data");
    // The in-memory API answers 409 for any month but the next one.
    await confirm(dialog);

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(JSON.parse(String(writes("POST")[0]?.[1]?.body))).toMatchObject({
      period: "2026-10",
    });
  });

  it("is busy until the server answers", async () => {
    setup();
    const { dialog } = await openPay("Paket data");
    const request = holdNext("POST");
    await confirm(dialog);

    const button = within(dialog).getByRole("button", {
      name: "Tandai dibayar",
    });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");

    request.release();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("Urungkan deletes the transaction, so the month is unpaid again", async () => {
    setup();
    const { dialog } = await openPay("Paket data");
    await confirm(dialog);
    await screen.findByText("Tagihan ditandai dibayar. Transaksi dibuat.");

    await userEvent.click(screen.getByRole("button", { name: "Urungkan" }));

    expect(
      await screen.findByText("Tagihan kembali belum dibayar"),
    ).toBeInTheDocument();
    expect(writes("DELETE").map(([path]) => path)).toStrictEqual([
      "/api/transactions/0b6e5f00-0000-4000-8000-000000000010",
    ]);
    expect(
      await screen.findByRole("button", { name: "Bayar Paket data" }),
    ).toBeInTheDocument();
  });

  describe("focus after Urungkan", () => {
    const paidName = () =>
      screen.getByRole("button", { name: "Ubah tagihan Paket data" });

    /** Pays Paket data; the focus is on its name under Sudah dibayar. */
    async function payPaket() {
      const { dialog } = await openPay("Paket data");
      await confirm(dialog);
      await waitFor(() => expect(paidName()).toHaveFocus());
    }

    async function undoWithKeyboard() {
      await userEvent.keyboard("{F8}");
      expect(screen.getByRole("button", { name: "Urungkan" })).toHaveFocus();
      await userEvent.keyboard("{Enter}");
    }

    // Urungkan gives the focus back to the paid name, which goes once the
    // month is unpaid again: the focus fell to the page (plan 2026-11-23,
    // U1). The bill's Bayar takes it instead.
    it("gives the focus to Bayar once the month is unpaid again", async () => {
      setup();
      await payPaket();

      await undoWithKeyboard();

      const bayar = await within(unpaidList()).findByRole("button", {
        name: "Bayar Paket data",
      });
      await waitFor(() => expect(bayar).toHaveFocus());
    });

    it("leaves the focus where it went while Urungkan was on its way", async () => {
      setup();
      await payPaket();
      const request = holdNext("DELETE");
      await undoWithKeyboard();
      const laptop = screen.getByRole("button", {
        name: "Bayar Cicilan laptop",
      });
      act(() => laptop.focus());

      request.release();

      await within(unpaidList()).findByRole("button", {
        name: "Bayar Paket data",
      });
      await screen.findByText("Tagihan kembali belum dibayar");
      await nextFrames();
      expect(laptop).toHaveFocus();
    });

    it("keeps the focus on the paid bill when Urungkan fails", async () => {
      setup();
      await payPaket();
      const request = holdNext("DELETE");
      await undoWithKeyboard();

      request.fail(
        new ApiError({ status: 500, code: "unknown", message: "x" }),
      );

      expect(
        await screen.findByText(
          "Transaksi gagal dihapus. Periksa koneksi lalu coba lagi.",
        ),
      ).toBeInTheDocument();
      await nextFrames();
      expect(paidName()).toHaveFocus();
    });

    // Left through the nav (its link keeps the focus) before the undo was
    // done: coming back does not pull the focus into the page.
    it("does not take the focus when the page shows again", async () => {
      const hiddenPage = (mode: "visible" | "hidden") => (
        <>
          <button type="button">Dashboard</button>
          <Activity mode={mode}>{page()}</Activity>
        </>
      );
      const { rerender } = renderWithProviders(hiddenPage("visible"));
      await payPaket();
      const request = holdNext("DELETE");
      await undoWithKeyboard();
      const nav = screen.getByRole("button", { name: "Dashboard" });
      act(() => nav.focus());
      rerender(hiddenPage("hidden"));

      request.release();
      await screen.findByText("Tagihan kembali belum dibayar");
      rerender(hiddenPage("visible"));

      await within(unpaidList()).findByRole("button", {
        name: "Bayar Paket data",
      });
      await nextFrames();
      expect(nav).toHaveFocus();
    });
  });

  it("checks the amount and the date before sending anything", async () => {
    setup();
    const { dialog } = await openPay("Paket data");
    await userEvent.clear(amountField(dialog));
    await userEvent.clear(dateField(dialog));
    await confirm(dialog);

    await waitFor(() =>
      expect(amountField(dialog)).toHaveAccessibleDescription("Isi nominal"),
    );
    expect(dateField(dialog)).toHaveAccessibleDescription("Pilih tanggal");
    expect(amountField(dialog)).toHaveFocus();
    expect(writes("POST")).toHaveLength(0);
  });

  it("says why when the month cannot be paid", async () => {
    // Paid meanwhile in another tab: the page still offers it.
    setup();
    const { dialog } = await openPay("Paket data");
    bills = bills.map((bill) =>
      bill.id === PAKET_ID ? paidThisMonth(bill) : bill,
    );
    await confirm(dialog);

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Periode ini sudah dibayar atau bukan giliran berikutnya",
    );
    expect(screen.getByRole("dialog", { name: "Tandai sudah dibayar?" })).toBe(
      dialog,
    );
    expect(
      screen.queryByText("Tagihan ditandai dibayar. Transaksi dibuat."),
    ).not.toBeInTheDocument();
  });

  it("shows a refusal on the field it concerns", async () => {
    setup();
    const { dialog } = await openPay("Paket data");
    const request = holdNext("POST");
    await confirm(dialog);
    request.fail(
      new ApiError({
        status: 400,
        code: "validation_error",
        message: "Data tidak valid",
        fieldErrors: { date: ["Tanggal tidak valid"] },
      }),
    );

    await waitFor(
      () =>
        expect(dateField(dialog)).toHaveAccessibleDescription(
          "Tanggal tidak valid",
        ),
      { timeout: 1000 },
    );
    expect(dateField(dialog)).toHaveFocus();
    // The field says it; the general message above the buttons stays away.
    expect(dialog).not.toHaveTextContent("Data tidak valid");
  });

  it("says why when the bill is gone, deleted in another tab", async () => {
    setup();
    const { dialog } = await openPay("Paket data");
    const request = holdNext("POST");
    await confirm(dialog);
    request.fail(
      new ApiError({
        status: 404,
        code: "not_found",
        message: "Data tidak ditemukan",
      }),
    );

    expect(
      await within(dialog).findByRole("alert", {}, { timeout: 1000 }),
    ).toHaveTextContent("Data tidak ditemukan");
  });

  it("closes with Tutup, paying nothing", async () => {
    setup();
    const { dialog } = await openPay("Paket data");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Tutup" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(writes("POST")).toHaveLength(0);
  });

  it("stays open and says so when the connection fails", async () => {
    setup();
    const { dialog } = await openPay("Paket data");
    const request = holdNext("POST");
    await confirm(dialog);
    request.fail(new TypeError("Failed to fetch"));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Tagihan gagal ditandai dibayar. Periksa koneksi lalu coba lagi.",
    );
    expect(
      within(dialog).getByRole("button", { name: "Tandai dibayar" }),
    ).toBeEnabled();
  });

  it("closes with Batal and returns focus to Bayar", async () => {
    setup();
    const { dialog, button } = await openPay("Paket data");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Batal" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(writes("POST")).toHaveLength(0);
  });

  it("moves focus to the bill under Sudah dibayar once it is paid", async () => {
    // Its Bayar, which opened the dialog, is gone with the row it was in.
    setup();
    const { dialog } = await openPay("Paket data");
    await confirm(dialog);

    await waitFor(() => {
      const paid = paidList();
      if (!paid) throw new Error("No paid list");
      expect(
        within(paid).getByRole("button", { name: "Ubah tagihan Paket data" }),
      ).toHaveFocus();
    });
  });

  it("moves focus once: the next dialog returns it to its own Bayar", async () => {
    setup();
    const paket = await openPay("Paket data");
    await confirm(paket.dialog);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Ubah tagihan Paket data" }),
      ).toHaveFocus(),
    );

    const laptop = await openPay("Cicilan laptop");
    await userEvent.click(
      within(laptop.dialog).getByRole("button", { name: "Batal" }),
    );
    await nextFrames();

    expect(laptop.button).toHaveFocus();
  });

  it("keeps focus on Bayar while an older month is still unpaid", async () => {
    // September and October unpaid, November paid: after September the bill
    // is listed under both, and Bayar (October now) is where to go on.
    bills = bills.map((bill) =>
      bill.id === PAKET_ID
        ? {
            ...paidThisMonth(bill),
            next: {
              period: "2026-09",
              dueDate: "2026-09-10",
              installment: null,
            },
            overdueCount: 2,
          }
        : bill,
    );
    setup();
    const { dialog, button } = await openPay("Paket data");
    await confirm(dialog);

    await waitFor(() =>
      expect(
        within(unpaidList()).getByText("Okt", { selector: "time span" }),
      ).toBeInTheDocument(),
    );
    await nextFrames();
    expect(
      within(unpaidList()).getByRole("button", { name: "Bayar Paket data" }),
    ).toBe(button);
    expect(button).toHaveFocus();
  });

  // Paid off with a month that is not this one, an installment is neither
  // still to pay nor paid this month: only its card under Cicilan is left
  // (plan 2026-11-23, U5a).
  describe("focus after the last installment", () => {
    /** 12 installments, 11 paid; the last one is for the month `last`. */
    const lastInstallment = (last: string) =>
      paidThrough(
        installmentBill("Cicilan laptop", {
          id: LAPTOP_ID,
          paidBefore: 11,
          firstPeriod: last,
          thisMonth: null,
        }),
        addMonths(last, -1),
      );
    const cardName = () =>
      within(screen.getByRole("list", { name: "Cicilan" })).getByRole(
        "button",
        { name: "Ubah tagihan Cicilan laptop" },
      );

    async function payLaptop() {
      setup();
      const { dialog } = await openPay("Cicilan laptop");
      await confirm(dialog);
      await screen.findByText("Semua angsuran sudah dibayar");
      await dialogClosed();
    }

    it.each([
      ["late", "2026-10"],
      ["ahead", "2026-12"],
    ])("moves to its name under Cicilan when paid %s", async (_when, last) => {
      bills = [lastInstallment(last)];
      await payLaptop();

      expect(cardName()).toHaveFocus();
    });

    it("stays on that name when the payment is undone", async () => {
      bills = [lastInstallment("2026-10")];
      await payLaptop();
      expect(cardName()).toHaveFocus();

      await userEvent.keyboard("{F8}{Enter}");

      await screen.findByRole("button", { name: "Bayar Cicilan laptop" });
      await screen.findByText("Tagihan kembali belum dibayar");
      await nextFrames();
      expect(cardName()).toHaveFocus();
    });
  });

  it("moves focus to the main content when the bill is gone", async () => {
    renderWithProviders(
      <main id="konten" tabIndex={-1}>
        {page()}
      </main>,
    );
    const { dialog } = await openPay("Paket data");
    // Deleted in another tab right after the payment, before the list loads.
    const answer = fetchApi.getMockImplementation();
    fetchApi.mockImplementation(async (path, init) => {
      const result = await answer?.(path, init);
      if (init?.method === "POST") {
        bills = bills.filter((bill) => bill.id !== PAKET_ID);
      }
      return result;
    });
    await confirm(dialog);
    await dialogClosed();

    expect(screen.queryByText("Paket data")).not.toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("leaves focus on Bayar when the list fails to load again", async () => {
    // The payment went through, but the page still shows the bill unpaid;
    // a later load moves it without taking the focus along.
    const { queryClient } = setup();
    const { dialog, button } = await openPay("Paket data");
    listFails = true;
    await confirm(dialog);

    await screen.findByText("Data gagal diperbarui. Coba lagi nanti.");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await nextFrames();
    expect(button).toHaveFocus();

    listFails = false;
    await act(() => queryClient.invalidateQueries({ queryKey: billKeys.all }));
    await waitFor(() => expect(button).not.toBeInTheDocument());
    await nextFrames();
    const paid = paidList();
    if (!paid) throw new Error("No paid list");
    expect(
      within(paid).getByRole("button", { name: "Ubah tagihan Paket data" }),
    ).not.toHaveFocus();
  });

  it("is closed again when the page was hidden and shown", async () => {
    const hiddenPage = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>{page()}</Activity>
    );
    const { rerender } = renderWithProviders(hiddenPage("visible"));
    await openPay("Paket data");

    rerender(hiddenPage("hidden"));
    rerender(hiddenPage("visible"));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("has no axe violations in the dialog", async () => {
    const { container } = setup();
    await openPay("Paket data");
    expect(await axe(container)).toHaveNoViolations();
  });
});
