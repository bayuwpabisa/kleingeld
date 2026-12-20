import { monthLabel } from "@/features/transactions/periods";
import { addMonths, formatDate, shortDate } from "@/lib/date";
import type { BillStatus } from "@/schemas/bill";

import {
  byDueDate,
  dueDateOf,
  installmentOf,
  installmentProgress,
} from "./bill-schedule";

// How the Bills page splits and adds up the bills of GET /api/bills. Pure.

export type BillSections = {
  /** Every bill with a month to pay, earliest due first (late ones first). */
  unpaid: BillStatus[];
  /** Bills whose month of today is paid, by due date. */
  paidThisMonth: BillStatus[];
  /** Every installment, the paid-off ones last. */
  installments: BillStatus[];
};

const collator = new Intl.Collator("id-ID", { sensitivity: "base" });

export function billSections(bills: readonly BillStatus[]): BillSections {
  const unpaid = bills.filter((bill) => {
    if (!bill.next) return false;
    // Paid this month and nothing older left: it waits for next month, and
    // shows under the payments of this month only. An older month left
    // unpaid (its payment deleted later) still lists it here.
    const payment = bill.thisMonth?.payment;
    return !payment || bill.next.period < payment.period;
  });

  const paidThisMonth = bills
    .filter((bill) => bill.thisMonth?.payment)
    .sort((a, b) => {
      const dueA = a.thisMonth?.dueDate ?? "";
      const dueB = b.thisMonth?.dueDate ?? "";
      if (dueA !== dueB) return dueA < dueB ? -1 : 1;
      return collator.compare(a.name, b.name);
    });

  return {
    unpaid: byDueDate(unpaid),
    paidThisMonth,
    installments: byDueDate(bills.filter((b) => b.kind === "installment")),
  };
}

/**
 * "Dibayar 8 Nov · Tagihan bulanan", or for an installment the one this
 * month paid: "Dibayar 12 Nov · angsuran 8 dari 12". Empty without a
 * payment this month.
 */
export function paidNote(bill: BillStatus, today: string): string {
  const month = bill.thisMonth;
  if (!month?.payment) return "";
  const paid = `Dibayar ${shortDate(month.payment.date, today)}`;
  const installment = installmentOf(bill, month.period);
  return installment === null
    ? `${paid} · Tagihan bulanan`
    : `${paid} · angsuran ${installment} dari ${bill.totalInstallments}`;
}

/**
 * What paying the next month leaves (the pay dialog): "Tagihan berikutnya
 * jatuh tempo 5 Des 2026.", "Setelah ini, November 2026 masih terlambat.",
 * or for the last installment "Ini angsuran terakhir. Cicilan lunas setelah
 * dibayar." Empty when nothing is left to pay.
 */
export function afterPaymentNote(bill: BillStatus, today: string): string {
  const next = bill.next;
  if (!next) return "";
  if (
    bill.totalInstallments !== null &&
    next.installment === bill.totalInstallments
  ) {
    return "Ini angsuran terakhir. Cicilan lunas setelah dibayar.";
  }
  // Months are paid in order, so the one after is unpaid, unless it is this
  // month and paid already (an older month's payment deleted later).
  let following = addMonths(next.period, 1);
  if (following === bill.thisMonth?.period && bill.thisMonth.payment) {
    following = addMonths(following, 1);
  }
  const due = dueDateOf(following, bill.dueDay);
  return due < today
    ? `Setelah ini, ${monthLabel(following)} masih terlambat.`
    : `Tagihan berikutnya jatuh tempo ${formatDate(due)}.`;
}

export type BillTotals = {
  /** This month's bills not paid yet: their amounts and how many. */
  dueAmount: number;
  dueCount: number;
  /** What this month's payments paid, and how many of the month's bills. */
  paidAmount: number;
  paidCount: number;
  /** Bills with a month now (an installment not over yet, every monthly). */
  monthCount: number;
  /** Installments not paid off, and what is left to pay of them. */
  activeInstallments: number;
  installmentsLeft: number;
};

export function billTotals(bills: readonly BillStatus[]): BillTotals {
  const totals: BillTotals = {
    dueAmount: 0,
    dueCount: 0,
    paidAmount: 0,
    paidCount: 0,
    monthCount: 0,
    activeInstallments: 0,
    installmentsLeft: 0,
  };
  for (const bill of bills) {
    const month = bill.thisMonth;
    if (month) {
      totals.monthCount += 1;
      if (month.payment) {
        totals.paidAmount += month.payment.amount;
        totals.paidCount += 1;
      } else {
        totals.dueAmount += bill.amount;
        totals.dueCount += 1;
      }
    }
    const progress = installmentProgress(bill);
    if (progress && bill.next) {
      totals.activeInstallments += 1;
      totals.installmentsLeft += progress.remaining;
    }
  }
  return totals;
}
