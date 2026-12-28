import type { BillPayment } from "@/schemas/bill";

import {
  type BillPlan,
  billSchedule,
  byDueDate,
  dueLabel,
  firstPeriodFor,
  installmentProgress,
  kindLabel,
} from "./bill-schedule";

const today = "2026-11-28";

const internet: BillPlan = {
  kind: "monthly",
  dueDay: 5,
  firstPeriod: "2026-09",
  totalInstallments: null,
  paidBefore: 0,
};

// 12 installments, 3 paid before: installments 4–12 are due Oct 2026 to
// Jun 2027.
const laptop: BillPlan = {
  kind: "installment",
  dueDay: 12,
  firstPeriod: "2026-10",
  totalInstallments: 12,
  paidBefore: 3,
};

function paid(period: string, amount = 330_000): BillPayment {
  return {
    period,
    transactionId: `tx-${period}`,
    amount,
    date: `${period}-05`,
  };
}

describe("firstPeriodFor", () => {
  it("starts this month while the due day is still ahead or today", () => {
    expect(firstPeriodFor(28, today)).toBe("2026-11");
    expect(firstPeriodFor(30, today)).toBe("2026-11");
    // 31 November does not exist: the 30th is still ahead.
    expect(firstPeriodFor(31, today)).toBe("2026-11");
  });

  it("starts next month once the due day has passed", () => {
    expect(firstPeriodFor(5, today)).toBe("2026-12");
    expect(firstPeriodFor(27, today)).toBe("2026-12");
    expect(firstPeriodFor(5, "2026-12-28")).toBe("2027-01");
  });

  it("uses the last day of a short month", () => {
    expect(firstPeriodFor(31, "2027-02-28")).toBe("2027-02");
    expect(firstPeriodFor(30, "2027-03-01")).toBe("2027-03");
  });
});

describe("billSchedule, monthly bills", () => {
  it("asks for the oldest month first, and counts the late ones", () => {
    expect(billSchedule(internet, [], today)).toStrictEqual({
      paidCount: 0,
      next: { period: "2026-09", dueDate: "2026-09-05", installment: null },
      overdueCount: 3,
      thisMonth: { period: "2026-11", dueDate: "2026-11-05", payment: null },
    });
  });

  it("moves to next month when every month so far is paid", () => {
    const payments = [paid("2026-09"), paid("2026-10"), paid("2026-11")];
    expect(billSchedule(internet, payments, today)).toStrictEqual({
      paidCount: 3,
      next: { period: "2026-12", dueDate: "2026-12-05", installment: null },
      overdueCount: 0,
      thisMonth: {
        period: "2026-11",
        dueDate: "2026-11-05",
        payment: paid("2026-11"),
      },
    });
  });

  it("goes back to a month whose payment was deleted", () => {
    const schedule = billSchedule(
      internet,
      [paid("2026-09"), paid("2026-11")],
      today,
    );
    expect(schedule.next?.period).toBe("2026-10");
    expect(schedule.overdueCount).toBe(1);
    expect(schedule.paidCount).toBe(2);
  });

  it("is not late on the due date itself", () => {
    const rent: BillPlan = { ...internet, dueDay: 28, firstPeriod: "2026-11" };
    expect(billSchedule(rent, [], today)).toMatchObject({
      next: { period: "2026-11", dueDate: today },
      overdueCount: 0,
    });
    expect(billSchedule(rent, [], "2026-11-29").overdueCount).toBe(1);
  });

  it("has nothing this month before its first month", () => {
    const later: BillPlan = { ...internet, firstPeriod: "2026-12" };
    expect(billSchedule(later, [], today)).toStrictEqual({
      paidCount: 0,
      next: { period: "2026-12", dueDate: "2026-12-05", installment: null },
      overdueCount: 0,
      thisMonth: null,
    });
  });

  it("uses the last day of a short month", () => {
    const end: BillPlan = { ...internet, dueDay: 31, firstPeriod: "2027-02" };
    expect(billSchedule(end, [], "2027-02-10").next).toStrictEqual({
      period: "2027-02",
      dueDate: "2027-02-28",
      installment: null,
    });
  });
});

describe("billSchedule, installments", () => {
  it("numbers the next installment after those paid before", () => {
    expect(billSchedule(laptop, [], today)).toStrictEqual({
      paidCount: 3,
      next: { period: "2026-10", dueDate: "2026-10-12", installment: 4 },
      overdueCount: 2,
      thisMonth: { period: "2026-11", dueDate: "2026-11-12", payment: null },
    });
    const schedule = billSchedule(
      laptop,
      [paid("2026-10"), paid("2026-11")],
      today,
    );
    expect(schedule.paidCount).toBe(5);
    expect(schedule.next).toStrictEqual({
      period: "2026-12",
      dueDate: "2026-12-12",
      installment: 6,
    });
  });

  it("has no next installment once paid off", () => {
    const all = [
      "2026-10",
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
      "2027-03",
      "2027-04",
      "2027-05",
      "2027-06",
    ].map((period) => paid(period));
    const schedule = billSchedule(laptop, all, today);
    expect(schedule.paidCount).toBe(12);
    expect(schedule.next).toBeNull();
    expect(schedule.overdueCount).toBe(0);
    expect(schedule.thisMonth?.payment).toStrictEqual(paid("2026-11"));
  });

  it("has nothing this month after its last installment", () => {
    const short: BillPlan = {
      ...laptop,
      firstPeriod: "2026-01",
      totalInstallments: 3,
      paidBefore: 0,
    };
    const schedule = billSchedule(
      short,
      [paid("2026-01"), paid("2026-02"), paid("2026-03")],
      today,
    );
    expect(schedule.thisMonth).toBeNull();
    expect(schedule.next).toBeNull();
  });

  it("counts only its own months as late", () => {
    const short: BillPlan = {
      ...laptop,
      firstPeriod: "2026-01",
      totalInstallments: 2,
      paidBefore: 0,
    };
    expect(billSchedule(short, [], today)).toMatchObject({
      overdueCount: 2,
      next: { period: "2026-01", installment: 1 },
      thisMonth: null,
    });
  });
});

describe("dueLabel", () => {
  const next = (dueDate: string) => ({
    period: dueDate.slice(0, 7),
    dueDate,
    installment: null,
  });

  it("names the due date while it is ahead", () => {
    expect(dueLabel({ next: next("2026-12-05"), overdueCount: 0 }, today)).toBe(
      "Jatuh tempo 5 Des",
    );
    expect(dueLabel({ next: next("2027-01-05"), overdueCount: 0 }, today)).toBe(
      "Jatuh tempo 5 Jan 2027",
    );
    expect(dueLabel({ next: next("2026-11-29"), overdueCount: 0 }, today)).toBe(
      "Jatuh tempo besok",
    );
    expect(dueLabel({ next: next(today), overdueCount: 0 }, today)).toBe(
      "Jatuh tempo hari ini",
    );
  });

  it("says how late it is", () => {
    expect(dueLabel({ next: next("2026-11-27"), overdueCount: 1 }, today)).toBe(
      "Terlambat 1 hari",
    );
    expect(dueLabel({ next: next("2026-11-05"), overdueCount: 1 }, today)).toBe(
      "Terlambat 23 hari",
    );
    expect(dueLabel({ next: next("2026-10-05"), overdueCount: 2 }, today)).toBe(
      "2 bulan terlambat",
    );
  });

  it("says when an installment is paid off", () => {
    expect(dueLabel({ next: null, overdueCount: 0 }, today)).toBe("Lunas");
  });
});

describe("kindLabel", () => {
  it("describes the bill", () => {
    expect(
      kindLabel({ kind: "monthly", totalInstallments: null, next: null }),
    ).toBe("Tagihan bulanan");
    expect(
      kindLabel({
        kind: "installment",
        totalInstallments: 12,
        next: { period: "2026-12", dueDate: "2026-12-12", installment: 4 },
      }),
    ).toBe("Cicilan 4 dari 12");
    expect(
      kindLabel({ kind: "installment", totalInstallments: 12, next: null }),
    ).toBe("Cicilan lunas");
  });
});

describe("installmentProgress", () => {
  it("counts the paid share down and what is left", () => {
    expect(
      installmentProgress({
        amount: 1_250_000,
        paidCount: 3,
        totalInstallments: 12,
      }),
    ).toStrictEqual({
      paid: 3,
      total: 12,
      percent: 25,
      remaining: 11_250_000,
    });
    expect(
      installmentProgress({
        amount: 600_000,
        paidCount: 7,
        totalInstallments: 12,
      })?.percent,
    ).toBe(58);
    // 91.7%: rounded down, so it never looks paid off too early.
    expect(
      installmentProgress({
        amount: 600_000,
        paidCount: 11,
        totalInstallments: 12,
      })?.percent,
    ).toBe(91);
  });

  it("is full when paid off", () => {
    expect(
      installmentProgress({
        amount: 500_000,
        paidCount: 6,
        totalInstallments: 6,
      }),
    ).toStrictEqual({ paid: 6, total: 6, percent: 100, remaining: 0 });
  });

  it("is empty for a monthly bill", () => {
    expect(
      installmentProgress({
        amount: 330_000,
        paidCount: 4,
        totalInstallments: null,
      }),
    ).toBeNull();
  });
});

describe("byDueDate", () => {
  const item = (name: string, dueDate: string | null) => ({
    name,
    next: dueDate
      ? { period: dueDate.slice(0, 7), dueDate, installment: null }
      : null,
  });

  it("puts the earliest due first, then by name, and paid-off last", () => {
    const bills = [
      item("Paket data", "2026-12-10"),
      item("Cicilan HP", null),
      item("Sewa kos", "2026-12-01"),
      item("internet", "2026-11-05"),
      item("Air", "2026-12-01"),
    ];
    expect(byDueDate(bills).map((b) => b.name)).toEqual([
      "internet",
      "Air",
      "Sewa kos",
      "Paket data",
      "Cicilan HP",
    ]);
    expect(bills[0]?.name).toBe("Paket data");
  });

  it("puts several paid-off installments last, by name", () => {
    const bills = [
      item("Sewa kos", "2026-12-01"),
      item("Motor", null),
      item("HP", null),
    ];
    expect(byDueDate(bills).map((b) => b.name)).toEqual([
      "Sewa kos",
      "HP",
      "Motor",
    ]);
  });
});
