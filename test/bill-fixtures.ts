import type { BillStatus } from "@/schemas/bill";

// Bills as GET /api/bills answers them on 2026-11-29, for tests.

const pad = (day: number) => String(day).padStart(2, "0");

/** A monthly bill whose November is due and unpaid. */
export function monthlyBill(
  name: string,
  dueDay: number,
  status: Partial<BillStatus> = {},
): BillStatus {
  return {
    id: `0b6e5f00-0000-4000-8000-${name.replace(/\W/g, "").padStart(12, "0").slice(-12)}`,
    kind: "monthly",
    name,
    category: { id: "cat-tagihan", name: "Tagihan", icon: "receipt" },
    amount: 100_000,
    dueDay,
    firstPeriod: "2026-06",
    totalInstallments: null,
    paidBefore: 0,
    paidCount: 5,
    next: {
      period: "2026-11",
      dueDate: `2026-11-${pad(dueDay)}`,
      installment: null,
    },
    overdueCount: 0,
    thisMonth: {
      period: "2026-11",
      dueDate: `2026-11-${pad(dueDay)}`,
      payment: null,
    },
    ...status,
  };
}

/** An installment of 12 × Rp600.000 due on the 12th, 7 paid, November next. */
export function installmentBill(
  name: string,
  status: Partial<BillStatus> = {},
): BillStatus {
  return monthlyBill(name, 12, {
    kind: "installment",
    amount: 600_000,
    totalInstallments: 12,
    paidBefore: 2,
    paidCount: 7,
    next: { period: "2026-11", dueDate: "2026-11-12", installment: 8 },
    ...status,
  });
}

/** The bill after November was paid on its due date (or with `amount`). */
export function paidThisMonth(
  bill: BillStatus,
  amount = bill.amount,
): BillStatus {
  const thisMonth = bill.thisMonth;
  if (!thisMonth) throw new Error(`${bill.name} has no month to pay`);
  const installment = bill.next?.installment ?? null;
  const paidOff =
    bill.totalInstallments !== null &&
    bill.paidCount + 1 >= bill.totalInstallments;
  return {
    ...bill,
    paidCount: bill.paidCount + 1,
    next: paidOff
      ? null
      : {
          period: "2026-12",
          dueDate: `2026-12-${pad(bill.dueDay)}`,
          installment: installment === null ? null : installment + 1,
        },
    overdueCount: 0,
    thisMonth: {
      ...thisMonth,
      payment: {
        period: thisMonth.period,
        transactionId: `0b6e5f00-0000-4000-8000-0000000000${pad(bill.dueDay)}`,
        amount,
        date: thisMonth.dueDate,
      },
    },
  };
}
