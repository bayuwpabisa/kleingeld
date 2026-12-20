/**
 * @jest-environment node
 */
import { addMonths, dayInMonth } from "../../lib/date";
import { DEFAULT_CATEGORIES } from "../default-categories";
import {
  buildDemoBills,
  type DemoBill,
  type DemoBillPayment,
  OVERDUE_BILL,
} from "./build-demo-bills";
import {
  buildDemoTransactions,
  type DemoCategory,
} from "./build-demo-transactions";
import { DEMO_CUSTOM_CATEGORIES } from "./demo-user";

const categories: DemoCategory[] = [
  ...DEFAULT_CATEGORIES,
  ...DEMO_CUSTOM_CATEGORIES,
].map((c, i) => ({ id: `cat-${i}`, name: c.name, type: c.type }));

const categoryById = new Map(categories.map((c) => [c.id, c]));

function eachDay(from: string, to: string) {
  const days: string[] = [];
  for (
    let day = Date.parse(`${from}T00:00:00Z`);
    day <= Date.parse(`${to}T00:00:00Z`);
    day += 24 * 60 * 60 * 1000
  ) {
    days.push(new Date(day).toISOString().slice(0, 10));
  }
  return days;
}

function bill(bills: readonly DemoBill[], name: string) {
  const found = bills.find((b) => b.name === name);
  if (!found) throw new Error(`No demo bill named ${name}`);
  return found;
}

function paymentsOf(payments: readonly DemoBillPayment[], name: string) {
  return payments.filter((p) => p.billName === name);
}

/** The periods of a bill from its first one to the month of `today`. */
function periodsUpTo(b: DemoBill, today: string) {
  const periods: string[] = [];
  for (
    let period = b.firstPeriod;
    period <= today.slice(0, 7);
    period = addMonths(period, 1)
  ) {
    periods.push(period);
  }
  return periods;
}

describe("buildDemoBills", () => {
  const today = "2026-11-26";
  const { bills, payments } = buildDemoBills({ today, categories });

  it("has five monthly bills and two installments in expense categories", () => {
    expect(bills.map((b) => [b.name, b.kind])).toEqual([
      ["Sewa kos", "monthly"],
      ["Internet rumah", "monthly"],
      ["Listrik PLN", "monthly"],
      ["Paket data", "monthly"],
      ["BPJS Kesehatan", "monthly"],
      ["Cicilan laptop", "installment"],
      ["Cicilan HP", "installment"],
    ]);
    for (const b of bills) {
      expect(categoryById.get(b.categoryId)?.type).toBe("expense");
      if (b.kind === "monthly") {
        expect(b.totalInstallments).toBeNull();
        expect(b.paidBefore).toBe(0);
      } else {
        expect(b.totalInstallments).toBeGreaterThan(b.paidBefore);
      }
    }
  });

  it("starts every bill in the first month of the demo", () => {
    for (const b of bills) expect(b.firstPeriod).toBe("2026-06");
  });

  it("pays a period once, on its due date, up to today", () => {
    const seen = new Set<string>();
    for (const p of payments) {
      const b = bill(bills, p.billName);
      expect(p.date).toBe(dayInMonth(p.billPeriod, b.dueDay));
      expect(p.date <= today).toBe(true);
      expect(p.billPeriod >= b.firstPeriod).toBe(true);
      expect(p.type).toBe("expense");
      expect(p.categoryId).toBe(b.categoryId);
      const key = `${p.billName} ${p.billPeriod}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it(`leaves only the latest past-due period of ${OVERDUE_BILL} unpaid, on every day`, () => {
    for (const day of eachDay("2026-01-01", "2027-01-31")) {
      const result = buildDemoBills({ today: day, categories });
      for (const b of result.bills) {
        const paid = new Set(
          paymentsOf(result.payments, b.name).map((p) => p.billPeriod),
        );
        const due = periodsUpTo(b, day).filter(
          (period) => dayInMonth(period, b.dueDay) <= day,
        );
        const unpaid = due.filter((period) => !paid.has(period));

        if (b.name === OVERDUE_BILL) {
          const pastDue = due.filter(
            (period) => dayInMonth(period, b.dueDay) < day,
          );
          expect(unpaid).toEqual([pastDue.at(-1)]);
        } else if (b.totalInstallments !== null) {
          const left = b.totalInstallments - b.paidBefore;
          expect(paid.size).toBe(Math.min(due.length, left));
        } else {
          expect(unpaid).toEqual([]);
        }
      }
    }
  });

  it("keeps Cicilan laptop going and Cicilan HP paid off, on every day", () => {
    for (const day of eachDay("2026-01-01", "2027-01-31")) {
      const result = buildDemoBills({ today: day, categories });
      const laptop = bill(result.bills, "Cicilan laptop");
      const phone = bill(result.bills, "Cicilan HP");
      const laptopPaid =
        laptop.paidBefore + paymentsOf(result.payments, laptop.name).length;
      const phonePaid =
        phone.paidBefore + paymentsOf(result.payments, phone.name).length;

      expect(laptopPaid).toBeGreaterThan(laptop.paidBefore);
      expect(laptopPaid).toBeLessThan(laptop.totalInstallments ?? 0);
      expect(phonePaid).toBe(phone.totalInstallments);
    }
  });

  it("numbers the installments in the notes", () => {
    const laptop = bill(bills, "Cicilan laptop");
    const notes = paymentsOf(payments, laptop.name).map((p) => p.note);
    expect(notes.at(0)).toBe(
      `Cicilan laptop (angsuran ${laptop.paidBefore + 1}/12)`,
    );
    expect(notes).toHaveLength(6);
    expect(notes.at(-1)).toBe(
      `Cicilan laptop (angsuran ${laptop.paidBefore + 6}/12)`,
    );
    expect(paymentsOf(payments, "Sewa kos").map((p) => p.note)).toEqual(
      Array.from({ length: 6 }, () => "Sewa kos"),
    );
  });

  it("varies the electricity payments and keeps the others at the bill amount", () => {
    const electricity = paymentsOf(payments, "Listrik PLN").map(
      (p) => p.amount,
    );
    for (const amount of electricity) {
      expect(amount).toBeGreaterThanOrEqual(280_000);
      expect(amount).toBeLessThanOrEqual(420_000);
      expect(amount % 500).toBe(0);
    }
    expect(new Set(electricity).size).toBeGreaterThan(1);

    for (const p of payments) {
      if (p.billName === "Listrik PLN") continue;
      expect(p.amount).toBe(bill(bills, p.billName).amount);
    }
  });

  // The installment numbers in the notes move with the demo's six-month
  // window, so only the date and the amount stay.
  it("keeps a period's date and amount when today moves forward", () => {
    const later = buildDemoBills({ today: "2026-12-26", categories });
    const before = new Map(
      payments.map((p) => [`${p.billName} ${p.billPeriod}`, p]),
    );
    let compared = 0;
    for (const p of later.payments) {
      const same = before.get(`${p.billName} ${p.billPeriod}`);
      if (!same) continue;
      compared += 1;
      expect({ date: p.date, amount: p.amount }).toEqual({
        date: same.date,
        amount: same.amount,
      });
    }
    expect(compared).toBeGreaterThan(30);
  });

  it("spends less than it earns in every full month, with the other transactions", () => {
    // The first day of every month for two years, and one late in a month.
    const days = [2026, 2027].flatMap((year) =>
      Array.from(
        { length: 12 },
        (_, i) => `${year}-${String(i + 1).padStart(2, "0")}-01`,
      ),
    );
    for (const day of [...days, today]) {
      const rows = [
        ...buildDemoTransactions({ today: day, categories }),
        ...buildDemoBills({ today: day, categories }).payments,
      ];
      const totals = new Map<string, { income: number; expense: number }>();
      for (const row of rows) {
        const month = row.date.slice(0, 7);
        const total = totals.get(month) ?? { income: 0, expense: 0 };
        total[row.type] += row.amount;
        totals.set(month, total);
      }
      for (const [month, total] of totals) {
        if (month === day.slice(0, 7)) continue;
        expect({ month, over: total.expense >= total.income }).toEqual({
          month,
          over: false,
        });
      }
    }
  });

  it("returns the same bills and payments for the same input", () => {
    expect(buildDemoBills({ today, categories })).toEqual({ bills, payments });
  });

  it("throws when a category it needs is missing", () => {
    expect(() =>
      buildDemoBills({
        today,
        categories: categories.filter((c) => c.name !== "Kesehatan"),
      }),
    ).toThrow(/Kesehatan/);
  });
});
