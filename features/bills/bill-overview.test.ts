import {
  installmentBill as installment,
  monthlyBill as monthly,
  paidThisMonth,
} from "@/test/bill-fixtures";

import {
  afterPaymentNote,
  billSections,
  billTotals,
  paidNote,
} from "./bill-overview";

// Today is 2026-11-29 in every case.

const sewa = paidThisMonth(monthly("Sewa kos", 1, { amount: 2_500_000 }));
const listrik = paidThisMonth(monthly("Listrik PLN", 8), 356_000);
// Due on the 10th and not paid: late.
const paket = monthly("Paket data", 10, { overdueCount: 1 });
// Added today with a due day already past: its first month is December.
const baru = monthly("Asuransi", 5, {
  firstPeriod: "2026-12",
  paidCount: 0,
  next: { period: "2026-12", dueDate: "2026-12-05", installment: null },
  thisMonth: null,
});
const laptop = paidThisMonth(installment("Cicilan laptop"));
const hp = installment("Cicilan HP", {
  totalInstallments: 6,
  paidCount: 6,
  next: null,
  thisMonth: null,
});

describe("billSections", () => {
  it("lists what is still to pay, earliest due first", () => {
    const { unpaid } = billSections([sewa, baru, paket, listrik, laptop, hp]);
    expect(unpaid.map((b) => b.name)).toStrictEqual(["Paket data", "Asuransi"]);
  });

  it("keeps a bill paid this month out of the unpaid ones", () => {
    const { unpaid, paidThisMonth } = billSections([sewa]);
    expect(unpaid).toStrictEqual([]);
    expect(paidThisMonth).toStrictEqual([sewa]);
  });

  it("still lists a bill whose older month is unpaid though this one is paid", () => {
    // October's payment was deleted after November was paid.
    const october = {
      ...sewa,
      next: { period: "2026-10", dueDate: "2026-10-01", installment: null },
      overdueCount: 1,
    };
    const { unpaid, paidThisMonth } = billSections([october]);
    expect(unpaid).toStrictEqual([october]);
    expect(paidThisMonth).toStrictEqual([october]);
  });

  it("lists this month's payments by due date", () => {
    const { paidThisMonth } = billSections([laptop, listrik, sewa]);
    expect(paidThisMonth.map((b) => b.name)).toStrictEqual([
      "Sewa kos",
      "Listrik PLN",
      "Cicilan laptop",
    ]);
  });

  it("lists this month's payments with the same due date by name", () => {
    const air = paidThisMonth(monthly("Air", 8));
    const { paidThisMonth: paid } = billSections([listrik, air]);
    expect(paid.map((b) => b.name)).toStrictEqual(["Air", "Listrik PLN"]);
  });

  it("lists every installment, the paid-off ones last", () => {
    const { installments } = billSections([hp, sewa, laptop, paket]);
    expect(installments.map((b) => b.name)).toStrictEqual([
      "Cicilan laptop",
      "Cicilan HP",
    ]);
  });

  it("lists nothing to pay for a paid-off installment", () => {
    expect(billSections([hp]).unpaid).toStrictEqual([]);
  });
});

describe("paidNote", () => {
  it("says when this month was paid, and what kind of bill it is", () => {
    expect(paidNote(listrik, "2026-11-29")).toBe(
      "Dibayar 8 Nov · Tagihan bulanan",
    );
  });

  it("names the installment this month paid, not the next one", () => {
    // Laptop's next one is the 9th; November paid the 8th.
    expect(laptop.next?.installment).toBe(9);
    expect(paidNote(laptop, "2026-11-29")).toBe(
      "Dibayar 12 Nov · angsuran 8 dari 12",
    );
  });

  it("is empty for a bill without a payment this month", () => {
    expect(paidNote(paket, "2026-11-29")).toBe("");
  });
});

describe("afterPaymentNote", () => {
  const today = "2026-11-29";

  it("says when the next month is due", () => {
    const internet = monthly("Internet rumah", 5);
    expect(afterPaymentNote(internet, today)).toBe(
      "Tagihan berikutnya jatuh tempo 5 Des 2026.",
    );
  });

  it("says a later month is still late", () => {
    // October and November both unpaid: paying October leaves November.
    const late = monthly("Paket data", 10, {
      next: { period: "2026-10", dueDate: "2026-10-10", installment: null },
      overdueCount: 2,
    });
    expect(afterPaymentNote(late, today)).toBe(
      "Setelah ini, November 2026 masih terlambat.",
    );
  });

  it("skips a later month that is already paid", () => {
    // October's payment was deleted after November was paid.
    const october = {
      ...paidThisMonth(monthly("Sewa kos", 1)),
      next: { period: "2026-10", dueDate: "2026-10-01", installment: null },
      overdueCount: 1,
    };
    expect(afterPaymentNote(october, today)).toBe(
      "Tagihan berikutnya jatuh tempo 1 Des 2026.",
    );
  });

  it("says the last installment pays the installment off", () => {
    const last = installment("Cicilan laptop", {
      paidCount: 11,
      next: { period: "2026-11", dueDate: "2026-11-12", installment: 12 },
    });
    expect(afterPaymentNote(last, today)).toBe(
      "Ini angsuran terakhir. Cicilan lunas setelah dibayar.",
    );
  });

  it("is empty for a paid-off installment", () => {
    expect(afterPaymentNote(hp, today)).toBe("");
  });
});

describe("billTotals", () => {
  it("adds up this month: what is still due and what was paid", () => {
    const totals = billTotals([sewa, listrik, paket, baru, laptop, hp]);
    expect(totals).toMatchObject({
      // Paket data only: Asuransi has no month now, the others are paid.
      dueAmount: 100_000,
      dueCount: 1,
      // What was paid, not the bills' amounts (Listrik: 356.000).
      paidAmount: 2_500_000 + 356_000 + 600_000,
      paidCount: 3,
      monthCount: 4,
    });
  });

  it("counts the installments still running and what is left of them", () => {
    // Laptop: 8 of 12 paid, 4 × 600.000 left; HP is paid off.
    expect(billTotals([laptop, hp, sewa])).toMatchObject({
      activeInstallments: 1,
      installmentsLeft: 2_400_000,
    });
  });

  it("is all zero without bills", () => {
    expect(billTotals([])).toStrictEqual({
      dueAmount: 0,
      dueCount: 0,
      paidAmount: 0,
      paidCount: 0,
      monthCount: 0,
      activeInstallments: 0,
      installmentsLeft: 0,
    });
  });
});
