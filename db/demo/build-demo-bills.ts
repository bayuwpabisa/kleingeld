import { addMonths, dayInMonth } from "../../lib/date";
import type { BillKind } from "../../schemas/bill";
import {
  DAY_MS,
  type DemoCategory,
  type DemoTransaction,
  MONTHS,
  mulberry32,
  type Rng,
  rupiah,
} from "./build-demo-transactions";

export type DemoBill = {
  name: string;
  categoryId: string;
  kind: BillKind;
  amount: number;
  dueDay: number;
  firstPeriod: string;
  totalInstallments: number | null;
  paidBefore: number;
};

/** A transaction that pays one month ("YYYY-MM") of a demo bill. */
export type DemoBillPayment = DemoTransaction & {
  billName: string;
  billPeriod: string;
};

type BillPlan = {
  name: string;
  category: string;
  kind: BillKind;
  amount: number;
  dueDay: number;
  totalInstallments?: number;
  paidBefore?: number;
  /** What was really paid, when it is not always the bill's amount. */
  paid?: (rng: Rng) => number;
};

/**
 * The bill whose latest past-due month is left unpaid, so the Tagihan page
 * always shows one that is late.
 */
export const OVERDUE_BILL = "Paket data";

/**
 * The demo's bills. Listrik PLN is paid a different amount each month (why
 * the amount can be changed when marking a bill paid). Cicilan laptop is
 * always part-way (2 paid before the demo starts, then one a month: 7 or 8 of
 * 12); Cicilan HP is paid off within the demo's first four months.
 */
const DEMO_BILL_PLAN: readonly BillPlan[] = [
  {
    name: "Sewa kos",
    category: "Tagihan",
    kind: "monthly",
    amount: 2_500_000,
    dueDay: 1,
  },
  {
    name: "Internet rumah",
    category: "Tagihan",
    kind: "monthly",
    amount: 330_000,
    dueDay: 5,
  },
  {
    name: "Listrik PLN",
    category: "Tagihan",
    kind: "monthly",
    amount: 350_000,
    dueDay: 8,
    paid: (rng) => rupiah(rng, 280_000, 420_000),
  },
  {
    name: "Paket data",
    category: "Tagihan",
    kind: "monthly",
    amount: 100_000,
    dueDay: 10,
  },
  {
    name: "BPJS Kesehatan",
    category: "Kesehatan",
    kind: "monthly",
    amount: 150_000,
    dueDay: 15,
  },
  {
    name: "Cicilan laptop",
    category: "Tagihan",
    kind: "installment",
    amount: 600_000,
    dueDay: 12,
    totalInstallments: 12,
    paidBefore: 2,
  },
  {
    name: "Cicilan HP",
    category: "Belanja",
    kind: "installment",
    amount: 500_000,
    dueDay: 20,
    totalInstallments: 6,
    paidBefore: 2,
  },
];

// Keeps the payment amounts apart from the daily transactions' random values,
// which are seeded by the day number alone.
const PAYMENT_SEED = 1_000_003;

/**
 * Builds the demo account's bills, all starting in the demo's first month,
 * and the transactions that pay them: every month whose due date is on or
 * before `today` ("YYYY-MM-DD") is paid on its due date, in order, except
 * the latest past-due month of `OVERDUE_BILL`. Pure: no database access.
 */
export function buildDemoBills({
  today,
  categories,
}: {
  today: string;
  categories: readonly DemoCategory[];
}): { bills: DemoBill[]; payments: DemoBillPayment[] } {
  const month = today.slice(0, 7);
  const firstPeriod = addMonths(month, -(MONTHS - 1));
  const bills: DemoBill[] = [];
  const payments: DemoBillPayment[] = [];

  for (const plan of DEMO_BILL_PLAN) {
    const category = categories.find(
      (c) => c.name === plan.category && c.type === "expense",
    );
    if (!category) {
      throw new Error(`Demo category "${plan.category}" is missing`);
    }
    const totalInstallments = plan.totalInstallments ?? null;
    const paidBefore = plan.paidBefore ?? 0;
    bills.push({
      name: plan.name,
      categoryId: category.id,
      kind: plan.kind,
      amount: plan.amount,
      dueDay: plan.dueDay,
      firstPeriod,
      totalInstallments,
      paidBefore,
    });

    const due: { period: string; date: string }[] = [];
    for (let period = firstPeriod; period <= month;) {
      const date = dayInMonth(period, plan.dueDay);
      if (date <= today) due.push({ period, date });
      period = addMonths(period, 1);
    }
    const skipped =
      plan.name === OVERDUE_BILL
        ? due.filter((d) => d.date < today).at(-1)?.period
        : undefined;

    let paidCount = paidBefore;
    for (const { period, date } of due) {
      if (period === skipped) continue;
      if (totalInstallments !== null && paidCount >= totalInstallments) break;
      paidCount += 1;
      const rng = mulberry32(
        Date.parse(`${date}T00:00:00Z`) / DAY_MS + PAYMENT_SEED,
      );
      payments.push({
        billName: plan.name,
        billPeriod: period,
        categoryId: category.id,
        type: "expense",
        amount: plan.paid ? plan.paid(rng) : plan.amount,
        date,
        note:
          totalInstallments === null
            ? plan.name
            : `${plan.name} (angsuran ${paidCount}/${totalInstallments})`,
      });
    }
  }

  return { bills, payments };
}
