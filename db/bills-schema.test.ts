/**
 * @jest-environment node
 */
import { eq } from "drizzle-orm";

import { bills, categories, transactions, users, type NewBill } from "./schema";
import {
  createTestDb,
  createTestUser,
  resetTestDb,
  TEST_DB_TIMEOUT,
  type TestDb,
} from "./testing/test-db";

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

// Drizzle wraps the Postgres error; the constraint name is on its cause.
async function constraintOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error: unknown) {
    const cause = error instanceof Error ? error.cause : undefined;
    if (cause && typeof cause === "object" && "constraint" in cause) {
      return cause.constraint;
    }
    throw error;
  }
  return null;
}

async function userWithBill(id: string, bill: Partial<NewBill> = {}) {
  const user = await createTestUser(db, id);
  const categoryId = user.byName("Tagihan").id;
  const [row] = await db
    .insert(bills)
    .values({
      userId: user.id,
      categoryId,
      kind: "monthly",
      name: "Internet rumah",
      amount: 330_000,
      dueDay: 5,
      firstPeriod: "2026-11",
      ...bill,
    })
    .returning();
  if (!row) throw new Error("The bill was not inserted");
  return { user, categoryId, bill: row };
}

function payment(
  userId: string,
  categoryId: string,
  billId: string | null,
  billPeriod: string | null,
) {
  return {
    userId,
    categoryId,
    type: "expense" as const,
    amount: 330_000,
    date: "2026-11-05",
    billId,
    billPeriod,
  };
}

describe("bills table", () => {
  it("keeps a monthly bill and an installment", async () => {
    const { user, categoryId } = await userWithBill("user-a");
    await db.insert(bills).values({
      userId: user.id,
      categoryId,
      kind: "installment",
      name: "Cicilan laptop",
      amount: 1_250_000,
      dueDay: 12,
      firstPeriod: "2026-11",
      totalInstallments: 12,
      paidBefore: 3,
    });

    const rows = await db
      .select({
        kind: bills.kind,
        totalInstallments: bills.totalInstallments,
        paidBefore: bills.paidBefore,
      })
      .from(bills)
      .orderBy(bills.kind);
    expect(rows).toEqual([
      { kind: "monthly", totalInstallments: null, paidBefore: 0 },
      { kind: "installment", totalInstallments: 12, paidBefore: 3 },
    ]);
  });

  it("rejects an amount that is not positive", async () => {
    const user = await createTestUser(db, "user-a");
    expect(
      await constraintOf(
        db.insert(bills).values({
          userId: user.id,
          categoryId: user.byName("Tagihan").id,
          kind: "monthly",
          name: "Internet",
          amount: 0,
          dueDay: 5,
          firstPeriod: "2026-11",
        }),
      ),
    ).toBe("bills_amount_positive");
  });

  it.each([0, 32])("rejects due day %p", async (dueDay) => {
    const user = await createTestUser(db, "user-a");
    expect(
      await constraintOf(
        db.insert(bills).values({
          userId: user.id,
          categoryId: user.byName("Tagihan").id,
          kind: "monthly",
          name: "Internet",
          amount: 1,
          dueDay,
          firstPeriod: "2026-11",
        }),
      ),
    ).toBe("bills_due_day_range");
  });

  it.each(["2026-13", "2026-1", "26-11", "2026-11-01"])(
    "rejects the first period %p",
    async (firstPeriod) => {
      const user = await createTestUser(db, "user-a");
      expect(
        await constraintOf(
          db.insert(bills).values({
            userId: user.id,
            categoryId: user.byName("Tagihan").id,
            kind: "monthly",
            name: "Internet",
            amount: 1,
            dueDay: 5,
            firstPeriod,
          }),
        ),
      ).toBe("bills_first_period_format");
    },
  );

  it.each<[string, Partial<NewBill>]>([
    ["a monthly bill with installments", { totalInstallments: 12 }],
    ["a monthly bill paid before", { paidBefore: 1 }],
    ["an installment without a count", { kind: "installment" }],
    [
      "an installment with one payment",
      { kind: "installment", totalInstallments: 1 },
    ],
    [
      "an installment already paid off",
      { kind: "installment", totalInstallments: 12, paidBefore: 12 },
    ],
    [
      "a negative count paid before",
      { kind: "installment", totalInstallments: 12, paidBefore: -1 },
    ],
  ])("rejects %s", async (_case, bill) => {
    const user = await createTestUser(db, "user-a");
    expect(
      await constraintOf(
        db.insert(bills).values({
          userId: user.id,
          categoryId: user.byName("Tagihan").id,
          kind: "monthly",
          name: "Internet",
          amount: 1,
          dueDay: 5,
          firstPeriod: "2026-11",
          ...bill,
        }),
      ),
    ).toBe("bills_installments");
  });

  it("keeps a category that still has a bill", async () => {
    const { categoryId } = await userWithBill("user-a");
    expect(
      await constraintOf(
        db.delete(categories).where(eq(categories.id, categoryId)),
      ),
    ).toBe("bills_category_id_categories_id_fk");
  });

  it("removes a user with their bills and payments", async () => {
    const { user, categoryId, bill } = await userWithBill("user-a");
    await db
      .insert(transactions)
      .values(payment(user.id, categoryId, bill.id, "2026-11"));

    await db.delete(users).where(eq(users.id, user.id));

    expect(await db.select().from(bills)).toHaveLength(0);
    expect(await db.select().from(transactions)).toHaveLength(0);
  });
});

describe("bill payments on transactions", () => {
  it("pays one period of a bill once", async () => {
    const { user, categoryId, bill } = await userWithBill("user-a");
    await db
      .insert(transactions)
      .values(payment(user.id, categoryId, bill.id, "2026-11"));

    expect(
      await constraintOf(
        db
          .insert(transactions)
          .values(payment(user.id, categoryId, bill.id, "2026-11")),
      ),
    ).toBe("transactions_bill_period_unique");
    await db
      .insert(transactions)
      .values(payment(user.id, categoryId, bill.id, "2026-12"));
    expect(await db.select().from(transactions)).toHaveLength(2);
  });

  it("allows any number of transactions without a bill", async () => {
    const user = await createTestUser(db, "user-a");
    const categoryId = user.byName("Tagihan").id;
    await db
      .insert(transactions)
      .values([
        payment(user.id, categoryId, null, null),
        payment(user.id, categoryId, null, null),
      ]);
    expect(await db.select().from(transactions)).toHaveLength(2);
  });

  it.each<[string, boolean, string | null]>([
    ["a bill without a period", true, null],
    ["a period without a bill", false, "2026-11"],
    ["a period that is not a month", true, "2026-11-05"],
  ])("rejects %s", async (_case, withBill, billPeriod) => {
    const { user, categoryId, bill } = await userWithBill("user-a");
    expect(
      await constraintOf(
        db
          .insert(transactions)
          .values(
            payment(user.id, categoryId, withBill ? bill.id : null, billPeriod),
          ),
      ),
    ).toBe("transactions_bill_link");
  });

  it("keeps a bill that still has payments", async () => {
    const { user, categoryId, bill } = await userWithBill("user-a");
    await db
      .insert(transactions)
      .values(payment(user.id, categoryId, bill.id, "2026-11"));

    expect(
      await constraintOf(db.delete(bills).where(eq(bills.id, bill.id))),
    ).toBe("transactions_bill_id_bills_id_fk");
  });
});
