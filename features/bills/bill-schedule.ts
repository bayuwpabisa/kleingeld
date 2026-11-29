import { addMonths, dayInMonth, shortDate } from "@/lib/date";
import type {
  BillKind,
  BillNext,
  BillPayment,
  BillStatus,
} from "@/schemas/bill";

// When a bill is due and what is paid. Pure, so the data access (which
// builds GET /api/bills) and the UI use the same rules.
//
// Months are paid in order: the next month to pay is always the oldest one
// without a payment, from the bill's first month on. An installment ends
// after its last month; a monthly bill never ends.

/** The fields of a bill its schedule depends on. */
export type BillPlan = {
  kind: BillKind;
  dueDay: number;
  firstPeriod: string;
  totalInstallments: number | null;
  paidBefore: number;
};

export type BillSchedule = Pick<
  BillStatus,
  "paidCount" | "next" | "overdueCount" | "thisMonth"
>;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The date a month of a bill is due: its due day, or the month's last day. */
export function dueDateOf(period: string, dueDay: number): string {
  return dayInMonth(period, dueDay);
}

/**
 * The first month of a new bill: this month while its due date is today or
 * still ahead, else next month.
 */
export function firstPeriodFor(dueDay: number, today: string): string {
  const month = today.slice(0, 7);
  return dueDateOf(month, dueDay) >= today ? month : addMonths(month, 1);
}

/** The last month of an installment; null for a monthly bill. */
export function lastPeriodOf(bill: BillPlan): string | null {
  if (bill.totalInstallments === null) return null;
  return addMonths(
    bill.firstPeriod,
    bill.totalInstallments - bill.paidBefore - 1,
  );
}

function monthsFrom(from: string, to: string): number {
  const [fromYear = 0, fromMonth = 1] = from.split("-").map(Number);
  const [toYear = 0, toMonth = 1] = to.split("-").map(Number);
  return (toYear - fromYear) * 12 + (toMonth - fromMonth);
}

/** Which installment a month pays, counting those paid before; null for a monthly bill. */
export function installmentOf(bill: BillPlan, period: string): number | null {
  return bill.kind === "installment"
    ? bill.paidBefore + monthsFrom(bill.firstPeriod, period) + 1
    : null;
}

/** A bill's schedule on `today` ("YYYY-MM-DD"), from its payments. */
export function billSchedule(
  bill: BillPlan,
  payments: readonly BillPayment[],
  today: string,
): BillSchedule {
  const byPeriod = new Map(payments.map((p) => [p.period, p]));
  const last = lastPeriodOf(bill);
  const inRange = (period: string) =>
    period >= bill.firstPeriod && (last === null || period <= last);

  let next: BillNext | null = null;
  for (
    let period = bill.firstPeriod;
    last === null || period <= last;
    period = addMonths(period, 1)
  ) {
    if (!byPeriod.has(period)) {
      next = {
        period,
        dueDate: dueDateOf(period, bill.dueDay),
        installment: installmentOf(bill, period),
      };
      break;
    }
  }

  // Every unpaid month whose due date has passed, not only the next one.
  let overdueCount = 0;
  if (next) {
    for (
      let period = next.period;
      inRange(period) && dueDateOf(period, bill.dueDay) < today;
      period = addMonths(period, 1)
    ) {
      if (!byPeriod.has(period)) overdueCount += 1;
    }
  }

  const month = today.slice(0, 7);
  const thisMonth = inRange(month)
    ? {
        period: month,
        dueDate: dueDateOf(month, bill.dueDay),
        payment: byPeriod.get(month) ?? null,
      }
    : null;

  return {
    paidCount: bill.paidBefore + payments.length,
    next,
    overdueCount,
    thisMonth,
  };
}

function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS,
  );
}

/**
 * "Jatuh tempo 5 Des", "Jatuh tempo besok", "Jatuh tempo hari ini",
 * "Terlambat 3 hari", "2 bulan terlambat", or "Lunas".
 */
export function dueLabel(
  bill: Pick<BillStatus, "next" | "overdueCount">,
  today: string,
): string {
  const { next, overdueCount } = bill;
  if (!next) return "Lunas";
  if (overdueCount >= 2) return `${overdueCount} bulan terlambat`;
  const days = daysBetween(today, next.dueDate);
  if (days < 0) return `Terlambat ${-days} hari`;
  if (days === 0) return "Jatuh tempo hari ini";
  if (days === 1) return "Jatuh tempo besok";
  return `Jatuh tempo ${shortDate(next.dueDate, today)}`;
}

/** "Tagihan bulanan", "Cicilan 4 dari 12" (the next one), "Cicilan lunas". */
export function kindLabel(
  bill: Pick<BillStatus, "kind" | "totalInstallments" | "next">,
): string {
  if (bill.kind === "monthly") return "Tagihan bulanan";
  if (!bill.next) return "Cicilan lunas";
  return `Cicilan ${bill.next.installment} dari ${bill.totalInstallments}`;
}

/**
 * How far an installment is: paid of total, the paid share (rounded down,
 * so it only says 100% when paid off) and the amount still to pay. Null for
 * a monthly bill.
 */
export function installmentProgress(
  bill: Pick<BillStatus, "amount" | "paidCount" | "totalInstallments">,
): { paid: number; total: number; percent: number; remaining: number } | null {
  const total = bill.totalInstallments;
  if (total === null) return null;
  const paid = Math.min(bill.paidCount, total);
  return {
    paid,
    total,
    percent: Math.floor((paid * 100) / total),
    remaining: (total - paid) * bill.amount,
  };
}

const collator = new Intl.Collator("id-ID", { sensitivity: "base" });

/**
 * Earliest due first (late bills come first, being earlier), then by name;
 * paid-off installments last. Returns a new array.
 */
export function byDueDate<T extends Pick<BillStatus, "name" | "next">>(
  bills: readonly T[],
): T[] {
  return [...bills].sort((a, b) => {
    if (!a.next || !b.next) {
      if (a.next) return -1;
      if (b.next) return 1;
      return collator.compare(a.name, b.name);
    }
    if (a.next.dueDate !== b.next.dueDate) {
      return a.next.dueDate < b.next.dueDate ? -1 : 1;
    }
    return collator.compare(a.name, b.name);
  });
}
