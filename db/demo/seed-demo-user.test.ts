/**
 * @jest-environment node
 */
import { eq, isNotNull } from "drizzle-orm";

import { bills, budgets, categories, transactions } from "../schema";
import {
  createTestDb,
  resetTestDb,
  TEST_DB_TIMEOUT,
  type TestDb,
} from "../testing/test-db";
import { buildDemoBills } from "./build-demo-bills";
import { buildDemoBudgets } from "./build-demo-budgets";
import { buildDemoTransactions } from "./build-demo-transactions";
import { DEMO_USER } from "./demo-user";
import { seedDemoUser } from "./seed-demo-user";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
}, TEST_DB_TIMEOUT);

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await resetTestDb(db);
});

const today = "2026-11-26";

async function demoCategories() {
  return db
    .select({ id: categories.id, name: categories.name, type: categories.type })
    .from(categories)
    .where(eq(categories.userId, DEMO_USER.id));
}

async function demoBudgets() {
  return db
    .select({ name: categories.name, amount: budgets.amount })
    .from(budgets)
    .innerJoin(categories, eq(categories.id, budgets.categoryId))
    .where(eq(budgets.userId, DEMO_USER.id))
    .orderBy(categories.name);
}

async function demoPayments() {
  return db
    .select({
      name: bills.name,
      period: transactions.billPeriod,
      categoryId: transactions.categoryId,
      type: transactions.type,
      amount: transactions.amount,
      date: transactions.date,
      note: transactions.note,
    })
    .from(transactions)
    .innerJoin(bills, eq(bills.id, transactions.billId))
    .where(eq(transactions.userId, DEMO_USER.id))
    .orderBy(bills.name, transactions.billPeriod);
}

const byNameThenPeriod = (
  x: { name: string; period: string | null },
  y: { name: string; period: string | null },
) =>
  x.name === y.name
    ? (x.period ?? "").localeCompare(y.period ?? "")
    : x.name < y.name
      ? -1
      : 1;

describe("seedDemoUser", () => {
  it("adds the demo transactions, bills and budgets", async () => {
    const result = await seedDemoUser(db, today);

    const cats = await demoCategories();
    const rows = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(eq(transactions.userId, DEMO_USER.id));

    const daily = buildDemoTransactions({ today, categories: cats });
    const demoBills = buildDemoBills({ today, categories: cats });
    const expectedCount = daily.length + demoBills.payments.length;
    expect(result.transactions).toBe(expectedCount);
    expect(rows).toHaveLength(expectedCount);
    expect(result.bills).toBe(demoBills.bills.length);

    const nameOf = new Map(cats.map((c) => [c.id, c.name]));
    const expectedBudgets = buildDemoBudgets({
      today,
      categories: cats,
      transactions: [...daily, ...demoBills.payments],
    })
      .map((b) => ({ name: nameOf.get(b.categoryId), amount: b.amount }))
      .sort((x, y) => (x.name ?? "").localeCompare(y.name ?? ""));
    expect(result.budgets).toBe(5);
    expect(await demoBudgets()).toEqual(expectedBudgets);
  });

  it("stores the bills and links each payment to its bill and period", async () => {
    await seedDemoUser(db, today);
    const cats = await demoCategories();
    const expected = buildDemoBills({ today, categories: cats });

    const stored = await db
      .select({
        name: bills.name,
        categoryId: bills.categoryId,
        kind: bills.kind,
        amount: bills.amount,
        dueDay: bills.dueDay,
        firstPeriod: bills.firstPeriod,
        totalInstallments: bills.totalInstallments,
        paidBefore: bills.paidBefore,
      })
      .from(bills)
      .where(eq(bills.userId, DEMO_USER.id))
      .orderBy(bills.name);
    expect(stored).toEqual(
      [...expected.bills].sort((x, y) => (x.name < y.name ? -1 : 1)),
    );

    expect(await demoPayments()).toEqual(
      expected.payments
        .map((p) => ({
          name: p.billName,
          period: p.billPeriod,
          categoryId: p.categoryId,
          type: p.type,
          amount: p.amount,
          date: p.date,
          note: p.note,
        }))
        .sort(byNameThenPeriod),
    );
    const linked = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(isNotNull(transactions.billId));
    expect(linked).toHaveLength(expected.payments.length);
  });

  it("can reset the demo again while it has bills and budgets", async () => {
    // Categories get new ids on every reset, so compare without them.
    const paymentsWithoutIds = async () =>
      (await demoPayments()).map((p) => ({
        name: p.name,
        period: p.period,
        type: p.type,
        amount: p.amount,
        date: p.date,
        note: p.note,
      }));
    await seedDemoUser(db, today);
    const firstBudgets = await demoBudgets();
    const firstPayments = await paymentsWithoutIds();

    const result = await seedDemoUser(db, today);

    expect(result.budgets).toBe(5);
    expect(result.bills).toBe(7);
    expect(await demoBudgets()).toEqual(firstBudgets);
    expect(await paymentsWithoutIds()).toEqual(firstPayments);
  });
});
